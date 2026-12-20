import { CATEGORIES } from "./categories";
import type { Category } from "./types";

/** 自分で決めた「このお店は次からこのカテゴリ」のルール。keyword がお店の名前に含まれていれば当てはまる。 */
export type CategoryRule = { keyword: string; category: Category };

export type CategoryGuess = {
  category: Category;
  /** true なら確認なしで確定してよい。false なら「確認待ち」に出す。 */
  confident: boolean;
};

// Gmail取り込みのメモは「デビットカード: AEON GROUP」「JALカード: ○○」のように
// 支払い方法の名前が前に付くので、お店の名前だけを取り出すために外す。
const MEMO_PREFIXES = ["デビットカード", "クレジットカード", "JALカード", "楽天ペイ"];

/** メモからお店の名前を取り出す(お店の名前がなければ null)。 */
export function storeNameFromMemo(memo: string | undefined | null): string | null {
  if (!memo) return null;
  let name = memo.trim();
  for (const prefix of MEMO_PREFIXES) {
    if (name === prefix) return null;
    const withColon = new RegExp(`^${prefix}\\s*[:：]\\s*`);
    if (withColon.test(name)) {
      name = name.replace(withColon, "");
      break;
    }
  }
  name = name.trim();
  return name.length > 0 ? name : null;
}

function normalize(text: string): string {
  // 全角英数を半角に、英字を大文字にそろえて、表記ゆれで外れないようにする
  return text
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/　/g, " ")
    .toUpperCase();
}

type BuiltInRule = { keywords: string[]; category: Category; confident: boolean };

// 上から順に見て、最初に当てはまったものを使う(例: 「スギ薬局」は医療費より先に日用品で拾う)。
// confident: false のものは、お店の種類だけでは決めきれないので「確認待ち」に出す。
const BUILT_IN_RULES: BuiltInRule[] = [
  // チャージは「お金の移動」で、支出として数えると二重になりうるので必ず確認してもらう
  { keywords: ["チャージ", "MOBILE SUICA", "モバイルSUICA", "SUICA"], category: "交通費", confident: false },
  {
    keywords: [
      "JR ",
      "JR CENTRAL",
      "WEST JAPAN RAILWAY",
      "EAST JAPAN RAILWAY",
      "SHINKANSEN",
      "JRC ",
      "JR東海",
      "JR西日本",
      "JR東日本",
      "新幹線",
      "鉄道",
      "電鉄",
      "METRO",
      "メトロ",
      "地下鉄",
      "OSAKA METRO",
      "タクシー",
      "TAXI",
      "全日空",
      "ANA航空",
      "高速バス",
      "市バス",
      "交通局",
      "日本航空",
      "PEACH",
      "ピーチ",
      "ENEOS",
      "エネオス",
      "コスモ石油",
      "出光",
      "パーキング",
      "PARKING",
      "駐車場",
    ],
    category: "交通費",
    confident: true,
  },
  {
    keywords: [
      "マクドナルド",
      "MCDONALD",
      "スターバックス",
      "STARBUCKS",
      "ドトール",
      "DOUTOR",
      "タリーズ",
      "TULLY",
      "コメダ",
      "すき家",
      "松屋",
      "吉野家",
      "なか卯",
      "サイゼリヤ",
      "ガスト",
      "くら寿司",
      "スシロー",
      "はま寿司",
      "モスバーガー",
      "ケンタッキー",
      "KFC",
      "ミスタードーナツ",
      "丸亀製麺",
      "UBER EATS",
      "UBEREATS",
      "出前館",
      "CAFE",
      "カフェ",
      "珈琲",
      "COFFEE",
      "レストラン",
      "RESTAURANT",
      "居酒屋",
      "ラーメン",
      "らーめん",
      "食堂",
    ],
    category: "外食費",
    confident: true,
  },
  {
    keywords: ["ダイソー", "DAISO", "キャンドゥ", "CAN DO", "CANDO", "セリア", "SERIA", "無印良品", "MUJI", "ニトリ", "NITORI", "ロフト", "LOFT", "ハンズ"],
    category: "日用品",
    confident: true,
  },
  // ドラッグストアは薬も日用品も買うので、日用品にしたうえで確認してもらう
  {
    keywords: ["マツモトキヨシ", "マツキヨ", "ウエルシア", "スギ薬局", "ココカラ", "サンドラッグ", "ダイコク", "ツルハ", "コクミン", "DRUG", "ドラッグ"],
    category: "日用品",
    confident: false,
  },
  { keywords: ["病院", "クリニック", "CLINIC", "医院", "歯科", "薬局", "HOSPITAL"], category: "医療費", confident: true },
  {
    keywords: [
      "TOHO",
      "映画",
      "シネマ",
      "CINEMA",
      "NETFLIX",
      "SPOTIFY",
      "AMAZON PRIME",
      "U-NEXT",
      "UNEXT",
      "DISNEY",
      "STEAM",
      "NINTENDO",
      "任天堂",
      "PLAYSTATION",
      "カラオケ",
      "KARAOKE",
      "ROUND1",
      "ラウンドワン",
    ],
    category: "娯楽費",
    confident: true,
  },
  // スーパーは食材が多いが、日用品も買うので食費にしたうえで確認してもらう
  {
    keywords: [
      "AEON",
      "イオン",
      "ライフ",
      "業務スーパー",
      "マックスバリュ",
      "西友",
      "SEIYU",
      "ダイエー",
      "万代",
      "玉出",
      "コープ",
      "COOP",
      "フレスコ",
      "関西スーパー",
      "スーパー",
      "SUPER",
      "MARKET",
      "マーケット",
    ],
    category: "食費",
    confident: false,
  },
  // コンビニは食事・お菓子・日用品のどれもありうるので、外食費にしたうえで確認してもらう
  {
    keywords: ["ローソン", "LAWSON", "セブン", "SEVEN", "7-ELEVEN", "ファミリーマート", "ファミマ", "FAMILYMART", "ミニストップ", "デイリーヤマザキ"],
    category: "外食費",
    confident: false,
  },
];

/**
 * お店の名前(またはメモ)からカテゴリを推測する。
 * 自分で決めたルールを最優先し、次に組み込みのルール、どれにも当てはまらなければ
 * 「その他」で確認待ちにする。
 */
export function guessCategory(memo: string | undefined | null, userRules: CategoryRule[] = []): CategoryGuess {
  const store = storeNameFromMemo(memo);
  if (!store) return { category: "その他", confident: false };
  const target = normalize(store);

  // 長いキーワードを先に見る(「スギ薬局 江坂店」のような細かいルールを、短いルールより優先する)
  const sortedUserRules = [...userRules]
    .filter((r) => r.keyword.trim().length > 0 && CATEGORIES.includes(r.category))
    .sort((a, b) => b.keyword.length - a.keyword.length);
  for (const rule of sortedUserRules) {
    if (target.includes(normalize(rule.keyword.trim()))) {
      return { category: rule.category, confident: true };
    }
  }

  // 「JR 」のように後ろに空白を付けたキーワードが、名前の最後でも当たるよう末尾に空白を足す
  const padded = target + " ";
  for (const rule of BUILT_IN_RULES) {
    if (rule.keywords.some((k) => padded.includes(normalize(k)))) {
      return { category: rule.category, confident: rule.confident };
    }
  }

  return { category: "その他", confident: false };
}

/** 確認待ちの画面で「次から自動で」を選んだときに保存するキーワード(お店の名前そのもの)。 */
export function ruleKeywordFor(memo: string | undefined | null): string | null {
  const store = storeNameFromMemo(memo);
  return store ? store.slice(0, 100) : null;
}

/** ルールのキーワードがこの支出のお店に当てはまるか(確認画面で同じお店の他の支出もまとめて確定するのに使う)。 */
export function ruleMatches(keyword: string, memo: string | undefined | null): boolean {
  const store = storeNameFromMemo(memo);
  if (!store || !keyword.trim()) return false;
  return normalize(store).includes(normalize(keyword.trim()));
}
