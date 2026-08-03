import { PAYMENT_METHOD_LABELS } from "./constants";
import type { Expense, Income } from "./types";

/**
 * Best-effort backup write to Google Sheets. localStorage stays the source
 * of truth for the app itself, so a failed sync (unset env var, network
 * issue, etc.) must never block or surface an error to the user.
 */
function syncToSheet(payload: Record<string, unknown>) {
  fetch("/api/sheet-sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch((err) => {
    console.error("kakeibo: sheet sync failed", err);
  });
}

export function syncExpenseToSheet(expense: Expense) {
  syncToSheet({
    app: "kakeibo",
    type: "支出",
    date: expense.date,
    category: expense.category,
    amount: expense.amount,
    paymentMethod: PAYMENT_METHOD_LABELS[expense.paymentMethod],
    billingDate: expense.billingDate ?? "",
    memo: expense.memo ?? "",
  });
}

export function syncIncomeToSheet(income: Income) {
  syncToSheet({
    app: "kakeibo",
    type: "収入",
    date: income.date,
    category: "",
    amount: income.amount,
    paymentMethod: PAYMENT_METHOD_LABELS[income.paymentMethod],
    billingDate: "",
    memo: income.memo ?? "",
  });
}
