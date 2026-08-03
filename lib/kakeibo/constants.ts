import type { PaymentMethod } from "./types";

export const STORAGE_KEYS = {
  balance: "kakeibo-app:balance",
  expenses: "kakeibo-app:expenses",
  incomes: "kakeibo-app:incomes",
} as const;

export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "paypay", "suica", "bank"];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "現金",
  paypay: "PayPay",
  suica: "Suica",
  bank: "銀行",
};
