import type { ReceiptLine, ReceiptReadResult } from "./receipt";

/**
 * 読み取り結果の見直し。品物の合計とレシートの合計を突き合わせ、
 * よくある読み違い(小計の行が混ざる、値引きがプラスになる、内税を外税と取り違える)を直す。
 */

// 品物ではない行(小計・合計・税・お預り・お釣りなど)。品名がこれで始まるプラスの行は除く
const NOT_ITEM = /^[\s*※＊・(（【[]*(小計|合計|総合計|総計|お?預り|お?預かり|お?釣り?|釣銭|現金|クレジット|電子マネー|消費税|内消費税|内税|外税|税額|税率|対象額?|(?:8|10)\s*[%％]\s*対象|点数|買上点数|お買上)/;

// 値引きの行。プラスの金額で読まれていたらマイナスにする
const DISCOUNT = /(値引|割引|ﾈﾋﾞｷ|ﾜﾘﾋﾞｷ|クーポン|ｸｰﾎﾟﾝ|[%％]\s*引|円\s*引|\bOFF\b)/i;

export function cleanLines(lines: ReceiptLine[]): ReceiptLine[] {
  const out: ReceiptLine[] = [];
  for (const line of lines) {
    if (line.price > 0 && NOT_ITEM.test(line.name)) continue;
    if (line.price > 0 && DISCOUNT.test(line.name)) {
      out.push({ ...line, price: -line.price });
      continue;
    }
    out.push(line);
  }
  return out;
}

export function sumLines(lines: ReceiptLine[]): number {
  return lines.reduce((sum, l) => sum + l.price, 0);
}

/** 品物の合計(外税なら税込み)とレシートの合計のずれ。合計が読めなければ null。 */
export function totalGap(result: ReceiptReadResult): number | null {
  if (result.total === null || result.lines.length === 0) return null;
  return result.total - (sumLines(result.lines) + (result.tax ?? 0));
}

/**
 * 計算で直せる取り違えを直す。
 * - 品物の合計がちょうどレシートの合計なのに税額も入っている → 内税を外税と取り違えたので税額を消す
 * - 税額が0以下 → 税額なしにする
 */
export function fixTax(result: ReceiptReadResult): ReceiptReadResult {
  if (result.tax && result.total !== null && sumLines(result.lines) === result.total) {
    return { ...result, tax: null };
  }
  if (result.tax !== null && result.tax <= 0) return { ...result, tax: null };
  return result;
}

/** 2つの読み取り結果のうち、合計とよく合う方を選ぶ(同じくらいなら最初の方)。 */
export function pickBetter(first: ReceiptReadResult, second: ReceiptReadResult | null): ReceiptReadResult {
  if (!second || second.lines.length === 0) return first;
  const a = totalGap(first);
  const b = totalGap(second);
  if (b === null) return first;
  if (a === null) return second;
  return Math.abs(b) < Math.abs(a) ? second : first;
}
