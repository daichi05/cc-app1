export type PaymentMethod = "cash" | "paypay" | "suica" | "bank";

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
  receiptImage?: string; // base64 data URL
  memo?: string;
}

export interface Balance {
  cash: number;
  paypay: number;
  suica: number;
  bank: number;
}

export interface Income {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  paymentMethod: PaymentMethod;
  memo?: string;
}
