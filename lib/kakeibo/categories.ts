import type { Category } from "./types";

export const CATEGORIES: Category[] = [
  "食費",
  "外食費",
  "菓子",
  "交通費",
  "交際費",
  "日用品",
  "娯楽費",
  "医療費",
  "その他",
];

export const CATEGORY_COLORS: Record<Category, string> = {
  食費: "#f59e0b",
  外食費: "#fb923c",
  菓子: "#f472b6",
  交通費: "#38bdf8",
  交際費: "#a78bfa",
  日用品: "#34d399",
  娯楽費: "#facc15",
  医療費: "#f87171",
  その他: "#94a3b8",
};

export const CATEGORY_DESCRIPTIONS: Record<Category, string> = {
  食費: "自炊のための食材・調味料等の材料購入",
  外食費: "飲食店での飲食、テイクアウト等の既製品・調理済み食品の購入",
  菓子: "スナック菓子、スイーツ等の嗜好品",
  交通費: "電車・バス・タクシー・ガソリン代等",
  交際費: "飲み会、プレゼント等の対人関係支出",
  日用品: "消耗品、生活雑貨",
  娯楽費: "趣味、エンタメ関連",
  医療費: "病院、薬局等",
  その他: "上記に該当しないもの",
};
