import { sanitizeReadResult, type ReceiptReadResult } from "./receipt";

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
const TIMEOUT_MS = 45_000;

const PROMPT = `これは日本のお店のレシートの写真です。書かれている内容を読み取り、指定の形のJSONだけを返してください。

- store: お店の名前(チェーン名と店舗名)。読めなければ null
- date: 買った日付を YYYY-MM-DD で。読めなければ null
- lines: 買った品物を上から順に1行ずつ。name は品名(略された品名はそのまま、半角カナは全角に)、price はその行で払った金額(円、整数)
  - 同じ品物を複数買った行は、数量をかけた後の金額にする
  - 値引き・割引・クーポンの行は、マイナスの金額で1行として入れる
  - 小計・合計・税・お預り・お釣り・ポイント・支払い方法の行は lines に入れない
- tax: 品物の値段が税抜きで、消費税が別に足されているとき(外税)の税額の合計。品物の値段が税込み(内税)なら null
- total: 実際に支払った合計金額。読めなければ null

レシートでない写真や、品物が読めないときは lines を空にしてください。`;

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

async function callModel(model: string, apiKey: string, mediaType: string, base64: string, withSchema: boolean) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ inlineData: { mimeType: mediaType, data: base64 } }, { text: PROMPT }],
          },
        ],
        generationConfig: withSchema
          ? { responseMimeType: "application/json", responseJsonSchema: RESPONSE_SCHEMA }
          : { responseMimeType: "application/json" },
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function readReceiptWithGemini(mediaType: string, base64: string): Promise<ReaderOutcome> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { kind: "not_configured" };

  const models = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : DEFAULT_MODELS;
  let rateLimited = false;

  for (const model of models) {
    let res: Response;
    try {
      res = await callModel(model, apiKey, mediaType, base64, true);
      // 形の指定(スキーマ)を受け付けないモデルなら、指定なしでもう一度頼む(形はプロンプトで伝えてある)
      if (res.status === 400) res = await callModel(model, apiKey, mediaType, base64, false);
    } catch (error) {
      console.error(`receipt-read: ${model} request failed`, error);
      continue;
    }

    // 回数制限(429)、モデルが無い・使えない(404/400)、混雑(503)のときは次のモデルを試す
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error(`receipt-read: ${model} returned ${res.status}`, detail.slice(0, 500));
      if (res.status === 429) rateLimited = true;
      if (res.status === 401 || res.status === 403) return { kind: "failed" };
      continue;
    }

    const json = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    } | null;
    const text = (json?.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text)
      .join("");
    const result = sanitizeReadResult(parseJson(text));
    if (result) return { kind: "ok", result };
    console.error(`receipt-read: ${model} returned unreadable output`, text.slice(0, 300));
  }

  return rateLimited ? { kind: "rate_limited" } : { kind: "failed" };
}
