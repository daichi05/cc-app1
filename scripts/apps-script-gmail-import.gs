// このファイルは、既存のApps Scriptプロジェクト(支出入力ログ用のコードが入っているプロジェクト)に
// 「新しいスクリプトファイル」として追加してください。同じプロジェクト内に共存できます。
//
// 設定手順:
// 1. 下の KAKEIBO_IMPORT_URL を本番のURLに書き換える(例: https://claude-code-eah2.vercel.app/api/kakeibo-import)
// 2. KAKEIBO_IMPORT_SECRET を、Vercelに設定したものと同じ値に書き換える
// 3. 「トリガー」画面で importPaymentEmails 関数を「時間主導型」「15分おき」などで実行するよう設定する

const KAKEIBO_IMPORT_URL = "https://YOUR-DOMAIN.vercel.app/api/kakeibo-import";
const KAKEIBO_IMPORT_SECRET = "REPLACE_WITH_THE_SAME_SECRET_AS_VERCEL";
const PROCESSED_LABEL = "kakeibo-imported";
// 解析またはAPI送信に失敗したメールに付ける、あくまで目印用のラベル。
// 検索の除外条件には使わない。Gmailは同じ件名の自動通知メールを1つの
// スレッドにまとめるため、スレッド単位で検索から除外すると、1通だけ解析に
// 失敗しただけで、その後同じスレッドに届く別の日の正常なメールまで
// 永久にスキップされてしまう不具合があったため(実際にこれが原因で
// ある日以降の取り込みが止まっていた)。除外は下記の「送信済みメッセージID」
// 方式に一本化し、このラベルは「どれが手動確認・手動入力が必要か」を
// Gmail上で見つけるための目印としてのみ使う。
const FAILED_LABEL = "kakeibo-needs-review";

// 送信済み(=家計簿への送信に成功した)メッセージIDの集合をここに保存し、
// 「このメッセージはもう送った」の判定に使う。検索対象は常に直近7日分
// (newer_than:7d)なので、7日より古いIDは毎回自動的に対象から外れ、
// 保存内容もそのタイミングで作り直すため肥大化しない。
const HANDLED_IDS_PROPERTY = "KAKEIBO_HANDLED_MESSAGE_IDS";

// Gmailの検索は1回の呼び出しにつき最大件数の制限があるため、ページ単位で処理する。
// Googleアカウント個人利用の場合、Apps Scriptは1回の実行につき約6分で
// 強制終了される。大量のメールを一度に取り込む場合は間に合わないことがあるため、
// 5分を目安に自主的に安全停止する(強制終了による中途半端な状態を避けるため)。
// 途中で打ち切った分は次回の実行(手動 or 定期トリガー)で続きから処理される。
function importPaymentEmails() {
  const startTime = Date.now();
  const TIME_BUDGET_MS = 5 * 60 * 1000;

  const processedLabel = getOrCreateLabel_(PROCESSED_LABEL);
  const failedLabel = getOrCreateLabel_(FAILED_LABEL);
  const query =
    "newer_than:7d (from:no-reply@pay.rakuten.co.jp OR from:smbc-debit@smbc-card.com OR from:statement@vpass.ne.jp)";

  const previouslyHandled = loadHandledIds_();
  const nextHandled = {};

  const PAGE_SIZE = 100;
  const MAX_PAGES = 20; // 安全のための上限(最大2000スレッドまで処理)
  let start = 0;
  let timeUp = false;

  for (let page = 0; page < MAX_PAGES && !timeUp; page++) {
    const threads = GmailApp.search(query, start, PAGE_SIZE);
    if (threads.length === 0) break;
    start += threads.length;

    for (let i = 0; i < threads.length; i++) {
      if (Date.now() - startTime > TIME_BUDGET_MS) {
        timeUp = true;
        break;
      }

      const thread = threads[i];
      let hasFailure = false;
      let hasNewSuccess = false;

      thread.getMessages().forEach((message) => {
        const id = message.getId();
        if (previouslyHandled[id]) {
          nextHandled[id] = true;
          return;
        }

        const from = message.getFrom();
        const body = message.getPlainBody();
        let parsed = null;

        if (from.indexOf("pay.rakuten.co.jp") !== -1) {
          parsed = parseRakutenPay_(body);
        } else if (from.indexOf("smbc-debit@smbc-card.com") !== -1) {
          parsed = parseSmbc_(body, "デビットカード", "debit");
        } else if (from.indexOf("statement@vpass.ne.jp") !== -1) {
          parsed = parseSmbc_(body, "クレジットカード", "credit");
        }

        if (parsed && sendToKakeibo_(parsed)) {
          nextHandled[id] = true;
          hasNewSuccess = true;
        } else {
          hasFailure = true;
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

// 楽天ペイの「楽天ペイお支払い完了のお知らせ」メールを解析
// (実際のメール本文で動作確認済み: ▼ご利用店舗/▼ご利用日時/▼決済総額 の行の直後に値が来る書式)
function parseRakutenPay_(body) {
  const shopMatch = body.match(/ご利用店舗\s*\n+([^\n]+)/);
  const amountMatch = body.match(/決済総額\s*\n+[¥￥]([\d,]+)/);
  const dateMatch = body.match(/ご利用日時\s*\n+(\d{4})\/(\d{2})\/(\d{2})/);
  if (!amountMatch || !dateMatch) return null;

  return {
    date: dateMatch[1] + "-" + dateMatch[2] + "-" + dateMatch[3],
    category: "その他",
    amount: Number(amountMatch[1].replace(/,/g, "")),
    paymentMethod: "rakutenpay",
    memo: shopMatch ? shopMatch[1].trim() : "楽天ペイ",
  };
}

// 三井住友カード系(デビット/クレジット)の「カードご利用のお知らせ」メールを解析
// 2つの書式に対応する:
// (A) Oliveフレキシブルペイ/デビット通知(実メールで動作確認済み):
//     「◇利用日  ：2026/08/07 21:19:08」「◇利用先　：LAWSON」「◇利用金額：1,081円」
//     先頭の記号(◇など)は環境によって変わりうるため、記号自体はマッチ対象にしない
// (B) 三井住友カードマスター(NL)本体からの通知(実メールで動作確認済み。(A)と違い
//     「利用先：」「利用金額：」の行がなく、日時の次の行に「店舗名<タブ>金額円」と並ぶ):
//     「ご利用日時：2026/08/08 18:38」
//     「ＡＭＡＺＯＮ．ＣＯ．ＪＰ（買物）　980円」
function parseSmbc_(body, memoLabel, paymentMethod) {
  let dateMatch = body.match(/利用日\s*[:：]\s*(\d{4})\/(\d{2})\/(\d{2})/);
  let shopMatch = body.match(/利用先\s*[:：]\s*([^\n]+)/);
  let amountMatch = body.match(/利用金額\s*[:：]\s*([\d,]+)\s*円/);

  if (!dateMatch || !amountMatch) {
    const altMatch = body.match(
      /ご利用日時\s*[:：]\s*(\d{4})\/(\d{2})\/(\d{2})[^\n]*\n([^\n]+?)[\t 　]+([\d,]+)\s*円/
    );
    if (altMatch) {
      dateMatch = [altMatch[0], altMatch[1], altMatch[2], altMatch[3]];
      shopMatch = [altMatch[0], altMatch[4]];
      amountMatch = [altMatch[0], altMatch[5]];
    }
  }

  if (!amountMatch || !dateMatch) return null;

  return {
    date: dateMatch[1] + "-" + dateMatch[2] + "-" + dateMatch[3],
    category: "その他",
    amount: Number(amountMatch[1].replace(/,/g, "")),
    paymentMethod: paymentMethod,
    memo: shopMatch ? memoLabel + ": " + shopMatch[1].trim() : memoLabel,
  };
}

// 成功したら true、失敗したら false を返す(呼び出し元で送信済み判定とラベルの出し分けに使う)
function sendToKakeibo_(payload) {
  const response = UrlFetchApp.fetch(KAKEIBO_IMPORT_URL, {
    method: "post",
    contentType: "application/json",
    headers: { "x-import-secret": KAKEIBO_IMPORT_SECRET },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  return response.getResponseCode() === 200;
}
