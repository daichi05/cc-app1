function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (data.app === "schedule") {
    writeScheduleDay(ss, data);
  } else {
    writeKakeiboEntry(ss, data);
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet(ss, name, header) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(header);
    sheet.getRange(1, 1, 1, header.length).setFontWeight("bold");
  }
  return sheet;
}

// ---------- 家計簿 ----------

function writeKakeiboEntry(ss, data) {
  const sheet = getOrCreateSheet(ss, "支出入力ログ", [
    "記録日時", "種別", "日付", "ジャンル", "金額", "支払い方法", "引き落とし予定日", "メモ",
  ]);
  sheet.appendRow([
    new Date(),
    data.type,
    data.date,
    data.category || "",
    data.amount,
    data.paymentMethod || "",
    data.billingDate || "",
    data.memo || "",
  ]);
  updateMonthlySummary(ss, sheet);
}

// 収支推移グラフのため、月ごとの収入・支出合計を別シートに再計算して書き出す
function updateMonthlySummary(ss, logSheet) {
  const rows = logSheet.getDataRange().getValues().slice(1);
  const totals = {};
  rows.forEach((r) => {
    const type = r[1];
    const date = String(r[2]);
    const amount = Number(r[4]) || 0;
    const month = date.slice(0, 7);
    if (!month) return;
    if (!totals[month]) totals[month] = { income: 0, expense: 0 };
    if (type === "収入") totals[month].income += amount;
    else totals[month].expense += amount;
  });

  const summary = getOrCreateSheet(ss, "月次集計", ["月", "収入", "支出"]);
  summary.getRange(2, 1, summary.getMaxRows() - 1, 3).clearContent();
  const months = Object.keys(totals).sort();
  months.forEach((month, i) => {
    summary.getRange(i + 2, 1, 1, 3).setValues([[month, totals[month].income, totals[month].expense]]);
  });
}

// ---------- スケジュール ----------

// その日のブロック一覧をまるごと送ってくるので、既存の同日行を消してから書き直す(1日=1スナップショット)
function writeScheduleDay(ss, data) {
  const sheet = getOrCreateSheet(ss, "スケジュール", ["日付", "タイトル", "開始", "終了", "種別"]);

  const values = sheet.getDataRange().getValues();
  for (let i = values.length - 1; i >= 1; i--) {
    if (values[i][0] === data.date) sheet.deleteRow(i + 1);
  }
  data.blocks.forEach((b) => {
    sheet.appendRow([data.date, b.title, b.start, b.end, b.kind]);
  });

  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).sort([
      { column: 1, ascending: true },
      { column: 3, ascending: true },
    ]);
  }
}
