import type { AssetPaymentMethod, PaymentMethod } from "./types";

export const STORAGE_KEYS = {
  balance: "kakeibo-app:balance",
  expenses: "kakeibo-app:expenses",
  incomes: "kakeibo-app:incomes",
} as const;

/** All payment methods, selectable for expenses. */
export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "paypay", "suica", "rakutenpay", "debit", "credit"];

/** Balance-backed methods only — used for the 残高 tab and for income destinations. */
export const ASSET_PAYMENT_METHODS: AssetPaymentMethod[] = ["cash", "paypay", "suica", "rakutenpay", "debit"];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "現金",
  paypay: "PayPay",
  suica: "Suica",
  rakutenpay: "楽天ペイ",
  debit: "デビットカード",
  credit: "クレジットカード",
};
