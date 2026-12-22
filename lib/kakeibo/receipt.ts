import { CATEGORIES } from "./categories";
import { guessCategory, type CategoryRule } from "./autoCategory";
import type { Category } from "./types";

/** レシートから読み取った1行(品名と金額)。値引きの行は price がマイナスになる。 */
export type ReceiptLine = {
  name: string;
  price: number;
};

/** 読み取りの結果。分からない項目は null。 */
export type ReceiptReadResult = {
  store: string | null;
  date: string | null; // YYYY-MM-DD
  lines: ReceiptLine[];
  /** 品物の値段が税抜きで、税が別に書かれているときの税額(内税なら null) */
  tax: number | null;
  /** レシートに書かれた合計(支払った額) */
  total: number | null;
};

/** 画面で編集する1行。ジャンルは行ごとに選ぶ。 */
export type ReceiptItem = ReceiptLine & {
  id: string;
  category: Category;
};

function normalize(text: string): string {
  return text
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[ｦ-ﾟ]+/g, (s) => s.normalize("NFKC"))
    .replace(/　/g, " ")
    .toUpperCase();
}

type ItemRule = { keywords: string[]; category: Category };

// 品名から決めるジャンル。上から順に見て、最初に当てはまったものを使う。
// ジャンルの意味は categories.ts の CATEGORY_DESCRIPTIONS に合わせる
// (弁当・惣菜などの調理済み食品は「外食費」、材料は「食費」)。
const ITEM_RULES: ItemRule[] = [
  {
    keywords: ["薬", "錠", "目薬", "湿布", "ロキソ", "バファリン", "マスク", "絆創膏", "バンドエイド", "診療", "処方"],
    category: "医療費",
  },
  {
    keywords: [
      "チョコ",
      "ポテト",
      "チップス",
      "スナック",
      "クッキー",
      "ビスケット",
      "グミ",
      "キャンディ",
      "飴",
      "ガム",
      "せんべい",
      "煎餅",
      "アイス",
      "ケーキ",
      "プリン",
      "ドーナツ",
      "大福",
      "団子",
      "菓子",
      "米菓",
      "シュークリーム",
      "ポッキー",
      "じゃがりこ",
      "カール",
      "スイーツ",
      "ゼリー",
      "タルト",
      "マカロン",
    ],
    category: "菓子",
  },
  {
    keywords: [
      "弁当",
      "べんとう",
      "おにぎり",
      "おむすび",
      "サンドイッチ",
      "サンド",
      "惣菜",
      "そうざい",
      "からあげ",
      "唐揚",
      "コロッケ",
      "カップ麺",
      "カップヌードル",
      "丼",
      "寿司",
      "すし",
      "握り",
      "ホットスナック",
      "ファミチキ",
      "からあげクン",
      "Lチキ",
      "中華まん",
      "肉まん",
      "おでん",
      "コーヒー",
      "COFFEE",
      "カフェラテ",
      "ラテ",
      "ドリンク",
      "お茶",
      "緑茶",
      "麦茶",
      "ジュース",
      "天然水",
      "ミネラルウォーター",
      "コーラ",
      "炭酸",
    ],
    category: "外食費",
  },
  {
    keywords: [
      "ティッシュ",
      "トイレット",
      "ペーパー",
      "洗剤",
      "柔軟剤",
      "シャンプー",
      "リンス",
      "コンディショナー",
      "ボディソープ",
      "石鹸",
      "せっけん",
      "歯ブラシ",
      "歯磨",
      "ハミガキ",
      "電池",
      "ゴミ袋",
      "ポリ袋",
      "ラップ",
      "アルミホイル",
      "スポンジ",
      "ハンドソープ",
      "綿棒",
      "カミソリ",
      "化粧",
      "ローション",
      "洗顔",
      "乾電池",
      "レジ袋",
    ],
    category: "日用品",
  },
  {
    keywords: [
      "野菜",
      "キャベツ",
      "レタス",
      "たまねぎ",
      "玉ねぎ",
      "玉葱",
      "にんじん",
      "人参",
      "じゃがいも",
      "トマト",
      "きゅうり",
      "ねぎ",
      "もやし",
      "豆腐",
      "納豆",
      "卵",
      "たまご",
      "玉子",
      "牛乳",
      "ヨーグルト",
      "チーズ",
      "バター",
      "肉",
      "豚",
      "牛",
      "鶏",
      "ミンチ",
      "ひき肉",
      "魚",
      "鮭",
      "さけ",
      "まぐろ",
      "米",
      "パン",
      "食パン",
      "うどん",
      "そば",
      "麺",
      "パスタ",
      "醤油",
      "しょうゆ",
      "味噌",
      "みそ",
      "塩",
      "砂糖",
      "油",
      "酢",
      "ソース",
      "マヨネーズ",
      "ケチャップ",
      "調味料",
      "だし",
      "果物",
      "バナナ",
      "りんご",
      "みかん",
    ],
    category: "食費",
  },
];

/**
 * 1行のジャンルを推測する。品名で決まればそれを使い、決まらなければお店の名前
 * (自分で決めたルールも含む)から決める。どちらでも決まらなければ「その他」。
 */
export function guessItemCategory(itemName: string, store: string | null, userRules: CategoryRule[] = []): Category {
  const name = normalize(itemName);
  for (const rule of ITEM_RULES) {
    if (rule.keywords.some((k) => name.includes(normalize(k)))) return rule.category;
  }
  if (store) return guessCategory(store, userRules).category;
  return "その他";
}

/** 読み取り結果を画面で編集する行にする。 */
export function toReceiptItems(result: ReceiptReadResult, userRules: CategoryRule[] = []): ReceiptItem[] {
  return result.lines.map((line) => ({
    ...line,
    id: crypto.randomUUID(),
    category: guessItemCategory(line.name, result.store, userRules),
  }));
}

export type ReceiptGroup = {
  category: Category;
  amount: number;
  names: string[];
};

/**
 * 行をジャンルごとにまとめる。税が別に書かれているレシートでは、税額を各ジャンルの
 * 金額の割合で分けて足す(端数は一番大きいジャンルに寄せ、合計が税込みの額と一致するようにする)。
 */
export function groupByCategory(items: ReceiptItem[], tax: number | null): ReceiptGroup[] {
  const map = new Map<Category, ReceiptGroup>();
  for (const item of items) {
    const group = map.get(item.category) ?? { category: item.category, amount: 0, names: [] };
    group.amount += item.price;
    if (item.name.trim()) group.names.push(item.name.trim());
    map.set(item.category, group);
  }

  const groups = CATEGORIES.map((c) => map.get(c)).filter((g): g is ReceiptGroup => !!g && g.amount !== 0);
  const subtotal = groups.reduce((sum, g) => sum + g.amount, 0);

  if (tax && tax > 0 && subtotal > 0) {
    let distributed = 0;
    for (const g of groups) {
      const share = Math.floor((tax * g.amount) / subtotal);
      g.amount += share;
      distributed += share;
    }
    const largest = groups.reduce((a, b) => (b.amount > a.amount ? b : a), groups[0]);
    largest.amount += tax - distributed;
  }

  return groups;
}

/** 読み取りAPIの返事が形として正しいかを確かめて、使える形に直す。 */
export function sanitizeReadResult(raw: unknown): ReceiptReadResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const toInt = (v: unknown): number | null => {
    const n = typeof v === "string" ? Number(v.replace(/[,¥円\s]/g, "")) : typeof v === "number" ? v : NaN;
    return Number.isFinite(n) ? Math.round(n) : null;
  };

  const rawLines = Array.isArray(r.lines) ? r.lines : [];
  const lines: ReceiptLine[] = [];
  for (const l of rawLines) {
    if (!l || typeof l !== "object") continue;
    const line = l as Record<string, unknown>;
    const price = toInt(line.price);
    const name = typeof line.name === "string" ? line.name.trim().slice(0, 60) : "";
    if (price === null || price === 0) continue;
    lines.push({ name: name || "(品名なし)", price });
  }

  const date = typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : null;
  const store = typeof r.store === "string" && r.store.trim() ? r.store.trim().slice(0, 60) : null;

  return { store, date, lines, tax: toInt(r.tax), total: toInt(r.total) };
}
