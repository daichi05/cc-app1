export type PaymentMethod = "cash" | "paypay" | "suica" | "rakutenpay" | "debit" | "credit";

/** Payment methods backed by a real-time balance (i.e. everything but credit card). */
export type AssetPaymentMethod = Exclude<PaymentMethod, "credit">;

export type Category =
  | "食費"
  | "外食費"
  | "菓子"
  | "交通費"
  | "交際費"
  | "日用品"
  | "娯楽費"
  | "医療費"
  | "その他";

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  category: Category;
  amount: number;
  paymentMethod: PaymentMethod;
  billingDate?: string; // クレジットカードの引き落とし予定日 (YYYY-MM-DD)
  receiptImage?: string; // base64 data URL
  memo?: string;
  needsReview?: boolean; // 自動で入った支出のうち、カテゴリを確認してほしいもの
  paymentUnconfirmed?: boolean; // 本人認証メールから入った支出など、支払いが終わったかを確かめてほしいもの
}

export interface Balance {
  cash: number;
  paypay: number;
  suica: number;
  rakutenpay: number;
  debit: number; // デビットカード = 銀行口座残高
}

export interface Income {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  paymentMethod: AssetPaymentMethod; // 収入先としてクレジットカードは選べない
  memo?: string;
}
