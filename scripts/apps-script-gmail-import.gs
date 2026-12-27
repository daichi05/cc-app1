// このファイルは、既存のApps Scriptプロジェクト(支出入力ログ用のコードが入っているプロジェクト)に
// 「新しいスクリプトファイル」として追加してください。同じプロジェクト内に共存できます。
//
// 設定手順(初回だけ):
// 1. Apps Scriptの「プロジェクトの設定」>「スクリプト プロパティ」に、次の2つを追加する
//      KAKEIBO_IMPORT_URL    : https://claude-code-eah2.vercel.app/api/kakeibo-import
//      KAKEIBO_IMPORT_SECRET : Vercelに設定した KAKEIBO_IMPORT_SECRET と同じ値
//    (以前はこのファイルの中に直接書く方式だったが、コードを貼り替えるたびに
//     「YOUR-DOMAIN」のままに戻ってしまい、全件の送信が失敗していたため、
//     コードの外のスクリプト プロパティに保存する方式に変えた)
//    (任意) KAKEIBO_START_DATE : 例 2026-12-27。この日より前に届いたメールは取り込まない。
//    家計簿にすでに手入力・明細取り込みした期間のメールがあるGmailで使うと、二重登録を防げる
// 2. エディタで checkKakeiboConnection を1回実行する。初回はGmailへのアクセス許可を
//    求められるので許可する。実行ログに「接続OK」と出れば準備完了
// 3. 「トリガー」画面で importPaymentEmails 関数を「時間主導型」「15分おき」などで実行するよう設定する
//    (すでにトリガーがある場合はそのままでよい)
// 4. 取り込みが止まっていた期間のメールもまとめて入れたい場合は、backfillPaymentEmails を1回実行する
//
// 対応しているメール:
// - 楽天ペイ(お支払い完了 / Suicaチャージ完了)
// - 三井住友カード(Oliveデビット / クレジット)
// - JALカード(三菱UFJニコス発行)のカードご利用のお知らせ
// - JALカード(三菱UFJニコス)の本人認証(3Dセキュア)ワンタイムパスワードのお知らせ
//   (ネットでの支払い時に届く。加盟店名と金額だけを読み、パスワードは読まない・送らない。
//    認証画面が出た支払いだけが対象で、店頭のQUICPayなどは届かない)
// 請求額のお知らせ・入会案内・キャンペーンなど「支出ではないメール」は、
// 確認用ラベルを付けずに読み飛ばす。

const PROCESSED_LABEL = "kakeibo-imported";
// 解析またはAPI送信に失敗したメールに付ける、あくまで目印用のラベル。
// 検索の除外条件には使わない。Gmailは同じ件名の自動通知メールを1つの
// スレッドにまとめるため、スレッド単位で検索から除外すると、1通だけ解析に
// 失敗しただけで、その後同じスレッドに届く別の日の正常なメールまで
// 永久にスキップされてしまう不具合があったため。除外は下記の
// 「送信済みメッセージID」方式に一本化し、このラベルは「どれが手動確認・
// 手動入力が必要か」をGmail上で見つけるための目印としてのみ使う。
const FAILED_LABEL = "kakeibo-needs-review";

// 送信済み(=家計簿への送信に成功した、または支出ではないので読み飛ばした)
// メッセージIDの集合をここに保存し、「このメッセージはもう処理した」の判定に使う。
// 検索対象は毎回の検索期間内だけなので、それより古いIDは自動的に外れ、肥大化しない。
const HANDLED_IDS_PROPERTY = "KAKEIBO_HANDLED_MESSAGE_IDS";
// 直近の送信失敗の内容(原因調査用)。checkKakeiboConnection の結果もここに残る。
const LAST_ERROR_PROPERTY = "KAKEIBO_LAST_ERROR";

const SENDERS_QUERY =
  "(from:no-reply@pay.rakuten.co.jp OR from:smbc-debit@smbc-card.com OR from:statement@vpass.ne.jp" +
  " OR from:cr.mufg.jp OR from:jalcard.co.jp OR from:info@mail-jcn.dnp-cdms.jp)";

// 15分おきなどの定期実行用。直近7日分を見る。
function importPaymentEmails() {
  runImport_(7);
}

// 取り込みが止まっていた期間をまとめて入れるための手動実行用。
// 家計簿API側で「同じ日・同じ金額・同じ支払方法・同じメモ」の支出は重複登録しないので、
// 何度実行しても同じ支出が二重に入ることはない。
function backfillPaymentEmails() {
  runImport_(150);
}

// 設定確認用。家計簿APIに「接続確認だけ」のリクエストを送り、結果を実行ログに出す。
function checkKakeiboConnection() {
  const config = getConfig_();
  // Gmailの許可確認も兼ねる(許可がない場合はここで許可画面が出る)
  GmailApp.search(SENDERS_QUERY + " newer_than:1d", 0, 1);
  const result = postToKakeibo_(config, { ping: true });
  if (result.ok) {
    Logger.log("接続OK: " + result.body);
  } else {
    Logger.log("接続できませんでした: " + result.error);
  }
}

function runImport_(days) {
  const startTime = Date.now();
  // Googleアカウント個人利用の場合、Apps Scriptは1回の実行につき約6分で
  // 強制終了される。5分を目安に自主的に安全停止する。
  // 途中で打ち切った分は次回の実行で続きから処理される。
  const TIME_BUDGET_MS = 5 * 60 * 1000;

  const config = getConfig_();
  const processedLabel = getOrCreateLabel_(PROCESSED_LABEL);
  const failedLabel = getOrCreateLabel_(FAILED_LABEL);
  const query = "newer_than:" + days + "d " + SENDERS_QUERY;

  const previouslyHandled = loadHandledIds_();
  const nextHandled = {};

  const PAGE_SIZE = 100;
  const MAX_PAGES = 20; // 安全のための上限(最大2000スレッドまで処理)
  let start = 0;
  let timeUp = false;
  let sent = 0;
  let failed = 0;

  for (let page = 0; page < MAX_PAGES && !timeUp; page++) {
    const threads = GmailApp.search(query, start, PAGE_SIZE);
    if (threads.length === 0) break;
    start += threads.length;

    for (let i = 0; i < threads.length; i++) {
      const thread = threads[i];
      if (Date.now() - startTime > TIME_BUDGET_MS) {
        timeUp = true;
        // 打ち切った分の処理済みIDは消さずに次回へ引き継ぐ
        carryOverHandled_(threads.slice(i), previouslyHandled, nextHandled);
        break;
      }

      let hasFailure = false;
      let hasNewSuccess = false;

      thread.getMessages().forEach((message) => {
        const id = message.getId();
        if (previouslyHandled[id]) {
          nextHandled[id] = true;
          return;
        }

        if (config.startDate && message.getDate() < config.startDate) {
          // 取り込み開始日より前のメールは対象外(すでに家計簿に入っている期間)
          nextHandled[id] = true;
          return;
        }

        const parsed = parseMessage_(message.getFrom(), message.getSubject(), message.getPlainBody(), message.getDate());

        if (parsed && parsed.skip) {
          // 支出ではないメール(請求額のお知らせ、入会案内など)は読み飛ばす
          nextHandled[id] = true;
          return;
        }

        if (parsed && sendToKakeibo_(config, parsed)) {
          nextHandled[id] = true;
          hasNewSuccess = true;
          sent++;
        } else {
          hasFailure = true;
          failed++;
        }
      });

      if (hasFailure) {
        thread.addLabel(failedLabel);
      } else if (hasNewSuccess) {
        thread.addLabel(processedLabel);
      }
    }

    if (threads.length < PAGE_SIZE) break;
  }

  saveHandledIds_(nextHandled);
  Logger.log("家計簿に送信: " + sent + "件 / 失敗: " + failed + "件" + (timeUp ? "(時間切れのため続きは次回)" : ""));
}

function carryOverHandled_(threads, previouslyHandled, nextHandled) {
  threads.forEach((thread) => {
    thread.getMessages().forEach((message) => {
      const id = message.getId();
      if (previouslyHandled[id]) nextHandled[id] = true;
    });
  });
}

// 送信元ごとに解析を振り分ける。
// 戻り値: 支出データ / { skip: true }(支出ではないので読み飛ばす) / null(解析失敗)
function parseMessage_(from, subject, body, receivedAt) {
  if (from.indexOf("pay.rakuten.co.jp") !== -1) {
    return parseRakutenPay_(body);
  }
  if (from.indexOf("smbc-debit@smbc-card.com") !== -1) {
    return parseSmbc_(body, "デビットカード", "debit");
  }
  if (from.indexOf("statement@vpass.ne.jp") !== -1) {
    // 「お支払い金額のお知らせ」などの請求額メールは個別の支出ではない
    if (subject.indexOf("ご利用のお知らせ") === -1) return { skip: true };
    return parseSmbc_(body, "クレジットカード", "credit");
  }
  if (from.indexOf("mail-jcn.dnp-cdms.jp") !== -1) {
    // 三菱UFJニコスの本人認証メールだけを対象にする(同じ送信元を他社が使う場合に備えて件名も確かめる)
    if (subject.indexOf("本人認証") === -1 || subject.indexOf("My Digital Connect") === -1) return { skip: true };
    return parseJal3ds_(body, receivedAt);
  }
  if (from.indexOf("cr.mufg.jp") !== -1 || from.indexOf("jalcard.co.jp") !== -1) {
    return parseJalCard_(body);
  }
  return null;
}

// 全角の数字・記号を半角にそろえる(カード会社の通知は全角数字のことがあるため)
function normalize_(text) {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/，/g, ",")
    .replace(/／/g, "/")
    .replace(/：/g, ":")
    .replace(/￥/g, "¥")
    .replace(/\r\n?/g, "\n");
}

function toIsoDate_(y, m, d) {
  return y + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2);
}

function toAmount_(text) {
  return Number(text.replace(/,/g, ""));
}

// 楽天ペイのメールを解析
// (1)「楽天ペイお支払い完了のお知らせ」: ▼ご利用店舗/▼ご利用日時/▼決済総額 の行の直後に値が来る
// (2)「Suica入金（チャージ）完了のお知らせ」: 「ご利用日時　2026/10/17(土) 19:45」「金額　2,327円」
//    (三井住友デビットでのSuicaチャージと同じく、チャージした時点で支出として記録する)
function parseRakutenPay_(body) {
  const text = normalize_(body);
  const dateMatch = text.match(/ご利用日時\s*(\d{4})\/(\d{1,2})\/(\d{1,2})/);

  if (text.indexOf("Suica") !== -1 && /チャージ/.test(text) && text.indexOf("決済総額") === -1) {
    const chargeMatch = text.match(/\n\s*金額\s*\n*\s*([\d,]+)\s*円/);
    if (!chargeMatch || !dateMatch) return null;
    return {
      date: toIsoDate_(dateMatch[1], dateMatch[2], dateMatch[3]),
      category: "その他",
      amount: toAmount_(chargeMatch[1]),
      paymentMethod: "rakutenpay",
      memo: "楽天ペイ: Suicaチャージ",
    };
  }

  const shopMatch = text.match(/ご利用店舗\s*\n+([^\n]+)/);
  const amountMatch = text.match(/決済総額\s*\n+\s*¥\s*([\d,]+)/);
  if (!amountMatch || !dateMatch) return null;

  return {
    date: toIsoDate_(dateMatch[1], dateMatch[2], dateMatch[3]),
    category: "その他",
    amount: toAmount_(amountMatch[1]),
    paymentMethod: "rakutenpay",
    memo: shopMatch ? shopMatch[1].trim() : "楽天ペイ",
  };
}

// 三井住友カード系(デビット/クレジット)の「カードご利用のお知らせ」メールを解析
// 2つの書式に対応する:
// (A) 「◇利用日  ：2026/08/07 21:19:08」「◇利用先　：LAWSON」「◇利用金額：1,081円」
//     先頭の記号(◇など)は環境によって変わりうるため、記号自体はマッチ対象にしない
// (B) 「ご利用日時：2026/08/08 18:38」の次の行に「ＡＭＡＺＯＮ．ＣＯ．ＪＰ（買物）　980円」
function parseSmbc_(body, memoLabel, paymentMethod) {
  const text = normalize_(body);
  let dateMatch = text.match(/利用日\s*:\s*(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  let shopMatch = text.match(/利用先\s*:\s*([^\n]+)/);
  let amountMatch = text.match(/利用金額\s*:\s*([\d,]+)\s*円/);

  if (!dateMatch || !amountMatch) {
    const altMatch = text.match(
      /ご利用日時\s*:\s*(\d{4})\/(\d{1,2})\/(\d{1,2})[^\n]*\n([^\n]+?)[\t 　]+([\d,]+)\s*円/
    );
    if (altMatch) {
      dateMatch = [altMatch[0], altMatch[1], altMatch[2], altMatch[3]];
      shopMatch = [altMatch[0], altMatch[4]];
      amountMatch = [altMatch[0], altMatch[5]];
    }
  }

  if (!amountMatch || !dateMatch) return null;

  return {
    date: toIsoDate_(dateMatch[1], dateMatch[2], dateMatch[3]),
    category: "その他",
    amount: toAmount_(amountMatch[1]),
    paymentMethod: paymentMethod,
    memo: shopMatch ? memoLabel + ": " + cleanShop_(shopMatch[1]) : memoLabel,
  };
}

// JALカード(三菱UFJニコス発行)の「カードご利用のお知らせ」メールを解析する。
// まだ実際の通知メールが届いていないため、項目名のゆれに広く対応させている:
//   日付  : ご利用日 / ご利用日時 / 利用日  (2026/12/20, 2026年12月20日 のどちらも可)
//   金額  : ご利用金額 / 利用金額           (1,234円, ¥1,234 のどちらも可)
//   利用先: ご利用先 / ご利用店名 / ご利用加盟店 / 利用先
// 値は項目名と同じ行(「:」区切り)でも、次の行でもよい。
// 金額の項目がないメール(入会案内、請求額のお知らせ、キャンペーンなど)は支出ではないので読み飛ばす。
function parseJalCard_(body) {
  const text = normalize_(body);
  // 項目名と値の間の区切り(空白、改行、「:」、【】や()の閉じかっこ)
  const SEP = "[\\s:】\\]）)]*";
  const amountMatch = text.match(new RegExp("(?:ご)?利用金額" + SEP + "¥?\\s*([\\d,]+)\\s*円?"));
  if (!amountMatch) return { skip: true };

  const dateMatch = text.match(
    new RegExp("(?:ご)?利用日(?:時)?" + SEP + "(\\d{4})\\s*[/年.\\-]\\s*(\\d{1,2})\\s*[/月.\\-]\\s*(\\d{1,2})")
  );
  if (!dateMatch) return null;

  const shopMatch = text.match(new RegExp("(?:ご)?利用(?:先|店名|店舗|加盟店)(?:名)?" + SEP + "([^\\n]+)"));

  return {
    date: toIsoDate_(dateMatch[1], dateMatch[2], dateMatch[3]),
    category: "その他",
    amount: toAmount_(amountMatch[1]),
    paymentMethod: "credit",
    memo: shopMatch && cleanShop_(shopMatch[1]) ? "JALカード: " + cleanShop_(shopMatch[1]) : "JALカード",
  };
}

// JALカード(三菱UFJニコス)の本人認証(3Dセキュア)メールを解析する。
// 本文の例:「加盟店名：JRWEST」「ご利用金額：JPY 850」。利用日は本文にないので、メールの受信日(日本時間)を使う。
// 金額0円(カード登録時の確認など)は支出ではないので読み飛ばす。
// 同じ支払いで認証をやり直すと同じ内容のメールが何通か届くが、家計簿API側で
// 「同じ日・同じ金額・同じメモ」は1件にまとめるので二重には入らない。
function parseJal3ds_(body, receivedAt) {
  const text = normalize_(body);
  const amountMatch = text.match(/ご利用金額\s*:\s*(?:JPY|¥|円)?\s*([\d,]+)/);
  if (!amountMatch) return null;
  const amount = toAmount_(amountMatch[1]);
  if (!amount) return { skip: true };
  const shopMatch = text.match(/加盟店名\s*:\s*([^\n]+)/);
  const date = Utilities.formatDate(receivedAt, "Asia/Tokyo", "yyyy-MM-dd");
  return {
    date: date,
    category: "その他",
    amount: amount,
    paymentMethod: "credit",
    memo: shopMatch && cleanShop_(shopMatch[1]) ? "JALカード: " + cleanShop_(shopMatch[1]) : "JALカード",
    // 認証画面を出しただけで払わなかった場合もメールは届くので、家計簿で「払った/払っていない」を確かめる
    unconfirmed: true,
  };
}

function cleanShop_(shop) {
  return shop.replace(/[\s　]*●[\s　]*$/, "").trim();
}

function getConfig_() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty("KAKEIBO_IMPORT_URL");
  const secret = props.getProperty("KAKEIBO_IMPORT_SECRET");
  if (!url || url.indexOf("YOUR-DOMAIN") !== -1 || !/^https:\/\//.test(url)) {
    throw new Error(
      "スクリプト プロパティ KAKEIBO_IMPORT_URL が未設定です。" +
        "https://claude-code-eah2.vercel.app/api/kakeibo-import を設定してください。"
    );
  }
  if (!secret || secret.indexOf("REPLACE_WITH") !== -1) {
    throw new Error("スクリプト プロパティ KAKEIBO_IMPORT_SECRET が未設定です。Vercelと同じ値を設定してください。");
  }
  const start = (props.getProperty("KAKEIBO_START_DATE") || "").trim();
  let startDate = null;
  if (start) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) {
      throw new Error("スクリプト プロパティ KAKEIBO_START_DATE は 2026-12-27 のような形で入れてください。");
    }
    startDate = new Date(start + "T00:00:00+09:00");
  }
  return { url: url.trim(), secret: secret.trim(), startDate: startDate };
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function loadHandledIds_() {
  const raw = PropertiesService.getScriptProperties().getProperty(HANDLED_IDS_PROPERTY);
  return raw ? JSON.parse(raw) : {};
}

function saveHandledIds_(map) {
  PropertiesService.getScriptProperties().setProperty(HANDLED_IDS_PROPERTY, JSON.stringify(map));
}

// 成功したら true、失敗したら false を返す(呼び出し元で送信済み判定とラベルの出し分けに使う)
function sendToKakeibo_(config, payload) {
  return postToKakeibo_(config, payload).ok;
}

// 通信エラーで実行全体が止まらないよう例外を握りつぶし、失敗理由を実行ログと
// スクリプト プロパティ KAKEIBO_LAST_ERROR に残す。
function postToKakeibo_(config, payload) {
  let code = 0;
  let body = "";
  try {
    const response = UrlFetchApp.fetch(config.url, {
      method: "post",
      contentType: "application/json",
      headers: { "x-import-secret": config.secret },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
      followRedirects: false,
    });
    code = response.getResponseCode();
    body = response.getContentText().slice(0, 300);
  } catch (e) {
    body = String(e);
  }

  if (code === 200) return { ok: true, body: body };

  const error = "HTTP " + code + " " + explainStatus_(code) + " / " + body;
  Logger.log("家計簿への送信に失敗: " + error + " / " + JSON.stringify(payload));
  PropertiesService.getScriptProperties().setProperty(
    LAST_ERROR_PROPERTY,
    new Date().toISOString() + " " + error
  );
  return { ok: false, error: error };
}

function explainStatus_(code) {
  if (code === 0) return "(URLに接続できない。KAKEIBO_IMPORT_URL を確認)";
  if (code === 401) return "(合言葉が違う、またはVercelの保護で止められている)";
  if (code === 404) return "(URLが違う)";
  if (code === 501) return "(Vercel側の環境変数が足りない)";
  if (code === 503) return "(Supabaseに接続できない。一時停止されていないか確認)";
  if (code >= 300 && code < 400) return "(転送された。本番のURLを指定する)";
  return "";
}
