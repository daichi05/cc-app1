import { sanitizeReadResult, type ReceiptReadResult } from "./receipt";
import { cleanLines, fixTax, pickBetter, totalGap } from "./receiptCheck";

/**
 * レシートの写真を Google の Gemini API(無料枠)で読む。サーバー側だけで使う。
 *
 * 必要な環境変数:
 * - GEMINI_API_KEY: Google AI Studio で作るAPIキー
 * - GEMINI_MODEL (任意): 使うモデル。未設定なら DEFAULT_MODELS を上から順に試す
 *
 * 無料枠では、送った内容が Google のサービス改善に使われることがある(料金ページに記載)。
 */
const DEFAULT_MODELS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"];
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
// 1回の問い合わせを待つ長さと、全体で待てる長さ(関数の上限 maxDuration=120秒より短く)
const TIMEOUT_MS = 55_000;
const TOTAL_BUDGET_MS = 105_000;
const MIN_CALL_MS = 8_000;

const PROMPT = `これは日本のお店のレシートの写真です。書かれている内容を正確に書き写し、指定の形のJSONだけを返してください。

写真について:
- 1枚目はレシート全体です。2枚目以降があれば、それはレシートを上から順に分けて拡大したもので、隣どうしは少し重なっています。
- 細かい文字や数字は拡大した写真で読み、品物の並び・行の数は1枚目で確かめてください。重なった部分の行を二重に数えないでください。

返す項目:
- store: お店の名前(チェーン名と店舗名)。読めなければ null
- date: 買った日付を YYYY-MM-DD で。和暦(令和8年など)は西暦に直す。読めなければ null
- lines: 買った品物を上から順に1行ずつ。name は品名、price はその品物で払った金額(円、整数)
- tax: 品物の値段が税抜きで、消費税が別に足されているとき(外税)の税額の合計(8%と10%があれば足す)。品物の値段が税込み(内税)なら null
- total: レシートの「合計」の金額(ポイントや電子マネーで払った分も含む、支払うべき総額)。読めなければ null

読み方の決まり:
- 品名は書いてある通りに写す。略された品名はそのまま、半角カナは全角に。想像で補わない。品名の前後の記号(※ * 軽 ★ 内 外 など、軽減税率や税の印)は品名に入れない
- 金額は行の右端の数字を使う。¥ や 円、カンマは付けない
- 「2個 × 単158」「@158 ×2」「2点」のような数量の行があるときは、その品物の price を数量をかけた後の金額(この例では316)にして1行にまとめる。数量の行だけを別の品物にしない
- 値引き・割引・クーポン・「○円引」「○%引」の行は、マイナスの金額で1行として入れる(name は「値引」など書いてある言葉。どの品物の値引きか分かれば「値引(品名)」)
- 小計・合計・税(内税・外税・対象額)・お預り・お釣り・ポイント残高・支払い方法・点数・レジ番号の行は lines に入れない
- 最後に、lines の price を全部足した額(外税なら tax も足す)が total と同じになるか確かめ、違えば数字を読み直す。数字の 1と7、3と8、5と6、0と8 は読み違えやすいので特に気をつける

レシートでない写真や、品物が読めないときは lines を空にしてください。`;

const recheckPrompt = (previous: ReceiptReadResult, gap: number) => `先ほどの読み取り結果は次の通りでした。

${JSON.stringify(previous)}

品物の金額の合計${previous.tax ? "(外税を含む)" : ""}がレシートの合計と${Math.abs(gap)}円${gap > 0 ? "足りません" : "多すぎます"}。
もう一度写真をよく見て、読み違えた数字、抜けた行、二重に数えた行、値引きの見落とし、数量のかけ忘れ、外税と内税の取り違えを直したJSONを、同じ形で返してください。
合計の読み違いなら total を直してください。見直しても正しいと分かったものは変えないでください。`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    store: { type: ["string", "null"] },
    date: { type: ["string", "null"] },
    lines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          price: { type: "integer" },
        },
        required: ["name", "price"],
      },
    },
    tax: { type: ["integer", "null"] },
    total: { type: ["integer", "null"] },
  },
  required: ["store", "date", "lines", "tax", "total"],
};

export type ReaderOutcome =
  | { kind: "ok"; result: ReceiptReadResult }
  | { kind: "not_configured" }
  | { kind: "rate_limited" }
  | { kind: "failed" };

/** モデルの返事からJSONの部分を取り出す(コードブロックで囲まれて返ってきても読めるように)。 */
function parseJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

type Image = { mediaType: string; base64: string };

// 形の指定(スキーマ)や解像度の指定を受け付けないモデルもあるので、断られたら外して頼み直す
// 考える量は「少なめ」にして待ち時間を短くする(合計との突き合わせと見直しはこちらでする)
const CONFIG_VARIANTS = [
  {
    responseMimeType: "application/json",
    responseJsonSchema: RESPONSE_SCHEMA,
    mediaResolution: "MEDIA_RESOLUTION_HIGH",
    thinkingConfig: { thinkingLevel: "low" },
  },
  { responseMimeType: "application/json", responseJsonSchema: RESPONSE_SCHEMA, mediaResolution: "MEDIA_RESOLUTION_HIGH" },
  { responseMimeType: "application/json", responseJsonSchema: RESPONSE_SCHEMA },
  { responseMimeType: "application/json" },
];

async function callModel(
  model: string,
  apiKey: string,
  images: Image[],
  prompt: string,
  variant: number,
  timeoutMs: number
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              ...images.map((img) => ({ inlineData: { mimeType: img.mediaType, data: img.base64 } })),
              { text: prompt },
            ],
          },
        ],
        generationConfig: CONFIG_VARIANTS[variant],
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

type CallOutcome =
  | { kind: "ok"; result: ReceiptReadResult; variant: number }
  | { kind: "rate_limited" }
  | { kind: "auth" }
  | { kind: "failed" };

/** 1つのモデルに1回読んでもらう。設定を断られたら設定を減らして頼み直す。 */
async function readOnce(
  model: string,
  apiKey: string,
  images: Image[],
  prompt: string,
  firstVariant: number,
  deadline: number
): Promise<CallOutcome> {
  let res: Response | null = null;
  let variant = firstVariant;
  try {
    for (; variant < CONFIG_VARIANTS.length; variant++) {
      const left = deadline - Date.now();
      if (left < MIN_CALL_MS) return { kind: "failed" };
      res = await callModel(model, apiKey, images, prompt, variant, Math.min(TIMEOUT_MS, left));
      if (res.status !== 400) break;
      const detail = await res.text().catch(() => "");
      console.error(`receipt-read: ${model} variant ${variant} returned 400`, detail.slice(0, 300));
    }
  } catch (error) {
    console.error(`receipt-read: ${model} request failed`, error);
    return { kind: "failed" };
  }
  if (!res || !res.ok) {
    if (res && res.status !== 400) {
      const detail = await res.text().catch(() => "");
      console.error(`receipt-read: ${model} returned ${res.status}`, detail.slice(0, 500));
    }
    if (res?.status === 429) return { kind: "rate_limited" };
    if (res?.status === 401 || res?.status === 403) return { kind: "auth" };
    return { kind: "failed" };
  }

  const json = (await res.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  } | null;
  const text = (json?.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  const raw = sanitizeReadResult(parseJson(text));
  if (!raw) {
    console.error(`receipt-read: ${model} returned unreadable output`, text.slice(0, 300));
    return { kind: "failed" };
  }
  return { kind: "ok", result: fixTax({ ...raw, lines: cleanLines(raw.lines) }), variant };
}

// 見直しを頼むのは、最初の読み取りがこの時間内に終わったときだけ(全体の待ち時間を抑える)
const RECHECK_BEFORE_MS = 50_000;

/**
 * レシートを読む。images の1枚目はレシート全体、2枚目以降は拡大した部分。
 * 品物の合計がレシートの合計と合わないときは、同じモデルにもう一度見直してもらい、合う方を使う。
 */
export async function readReceiptWithGemini(images: Image[]): Promise<ReaderOutcome> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { kind: "not_configured" };

  const models = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : DEFAULT_MODELS;
  const started = Date.now();
  const deadline = started + TOTAL_BUDGET_MS;
  let rateLimited = false;

  for (const model of models) {
    if (deadline - Date.now() < MIN_CALL_MS) break;
    const first = await readOnce(model, apiKey, images, PROMPT, 0, deadline);
    if (first.kind === "auth") return { kind: "failed" };
    if (first.kind === "rate_limited") rateLimited = true;
    // 回数制限、モデルが無い・使えない、混雑などのときは次のモデルを試す
    if (first.kind !== "ok") continue;

    const gap = totalGap(first.result);
    if (gap === null || gap === 0 || Date.now() - started > RECHECK_BEFORE_MS) {
      return { kind: "ok", result: first.result };
    }

    const second = await readOnce(model, apiKey, images, recheckPrompt(first.result, gap), first.variant, deadline);
    const result = pickBetter(first.result, second.kind === "ok" ? second.result : null);
    console.log(
      `receipt-read: ${model} gap ${gap} -> ${second.kind === "ok" ? totalGap(second.result) : second.kind}, used ${
        result === first.result ? "first" : "recheck"
      }`
    );
    return { kind: "ok", result };
  }

  return rateLimited ? { kind: "rate_limited" } : { kind: "failed" };
}
