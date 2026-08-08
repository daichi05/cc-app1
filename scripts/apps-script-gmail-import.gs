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
// 解析またはAPI送信に失敗したメールに付けるラベル。ここが付いたものは自動では
// 再試行しない(同じ内容なので再実行しても同じ結果になるため)。Gmailでこの
// ラベルを検索すれば、どのメールが取り込めていないか確認できる。
const FAILED_LABEL = "kakeibo-needs-review";

// Gmailの検索は1回の呼び出しにつき最大件数の制限があるため、ページ単位で処理する。
// 処理済み・失敗のスレッドにはその都度ラベルを付けて検索対象から外れるようにし、
// 「-label:...」で常に未処理分だけを先頭(start:0)から取り直す。
// (startをインクリメントして次ページを取ろうとすると、ラベル付与で母集団が
//  ずれてしまい一部のメールを取りこぼすため、あえて毎回0から取り直している)
//
// Googleアカウント個人利用の場合、Apps Scriptは1回の実行につき約6分で
// 強制終了される。大量のメールを一度に取り込む場合は間に合わないことがあるため、
// 5分を目安に自主的に安全停止する(強制終了による中途半端な状態を避けるため)。
// 未処理分は次回の実行(手動 or 定期トリガー)で続きから処理されるので、
// 大量のバックフィル時は「実行」を数回繰り返せば最終的にすべて取り込まれる。
function importPaymentEmails() {
  const startTime = Date.now();
  const TIME_BUDGET_MS = 5 * 60 * 1000;

  const processedLabel = getOrCreateLabel_(PROCESSED_LABEL);
  const failedLabel = getOrCreateLabel_(FAILED_LABEL);
  const query =
    "newer_than:7d -label:" +
    PROCESSED_LABEL +
    " -label:" +
    FAILED_LABEL +
    " (from:no-reply@pay.rakuten.co.jp OR from:smbc-debit@smbc-card.com OR from:statement@vpass.ne.jp)";

  const PAGE_SIZE = 100;
  const MAX_PAGES = 20; // 安全のための上限(最大2000スレッドまで処理)

  for (let page = 0; page < MAX_PAGES; page++) {
    if (Date.now() - startTime > TIME_BUDGET_MS) break;

    const threads = GmailApp.search(query, 0, PAGE_SIZE);
    if (threads.length === 0) break;

    for (let i = 0; i < threads.length; i++) {
      if (Date.now() - startTime > TIME_BUDGET_MS) break;

      const thread = threads[i];
      let allOk = true;

      thread.getMessages().forEach((message) => {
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

        if (parsed) {
          if (!sendToKakeibo_(parsed)) allOk = false;
        } else {
          allOk = false;
        }
      });

      thread.addLabel(allOk ? processedLabel : failedLabel);
    }

    if (threads.length < PAGE_SIZE) break;
  }
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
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

// 成功したら true、失敗したら false を返す(呼び出し元でラベルの出し分けに使う)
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
