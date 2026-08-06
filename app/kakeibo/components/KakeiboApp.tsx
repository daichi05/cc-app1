"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { STORAGE_KEYS } from "@/lib/kakeibo/constants";
import type { AssetPaymentMethod, Balance, Expense, Income } from "@/lib/kakeibo/types";
import { syncExpenseToSheet, syncIncomeToSheet } from "@/lib/kakeibo/sheetSync";
import BottomNav from "./BottomNav";
import HomeTab from "./HomeTab";
import BalanceTab from "./BalanceTab";
import ExpenseInputTab from "./ExpenseInputTab";
import HistoryTab from "./HistoryTab";

export type TabKey = "home" | "balance" | "input" | "history";

const DEFAULT_BALANCE: Balance = { cash: 0, paypay: 0, suica: 0, rakutenpay: 0, debit: 0 };

const TAB_TITLES: Record<TabKey, string> = {
  home: "ホーム",
  balance: "残高",
  input: "支出入力",
  history: "収支一覧",
};

export default function KakeiboApp() {
  const [balance, setBalance] = useLocalStorage<Balance>(STORAGE_KEYS.balance, DEFAULT_BALANCE);
  const [expenses, setExpenses] = useLocalStorage<Expense[]>(STORAGE_KEYS.expenses, []);
  const [incomes, setIncomes] = useLocalStorage<Income[]>(STORAGE_KEYS.incomes, []);
  const [tab, setTab] = useState<TabKey>("home");

  const adjustBalance = (method: AssetPaymentMethod, delta: number) => {
    setBalance((prev) => ({ ...prev, [method]: prev[method] + delta }));
  };

  const addExpense = (input: Omit<Expense, "id">) => {
    const expense: Expense = { ...input, id: crypto.randomUUID() };
    setExpenses((prev) => [expense, ...prev]);
    // クレジットカードは実際の引き落としまで残高に影響しないため対象外
    if (input.paymentMethod !== "credit") {
      adjustBalance(input.paymentMethod, -input.amount);
    }
    syncExpenseToSheet(expense);
  };

  const addIncome = (input: Omit<Income, "id">) => {
    const income: Income = { ...input, id: crypto.randomUUID() };
    setIncomes((prev) => [income, ...prev]);
    adjustBalance(input.paymentMethod, input.amount);
    syncIncomeToSheet(income);
  };

  const updateBalanceField = (method: AssetPaymentMethod, amount: number) => {
    setBalance((prev) => ({ ...prev, [method]: amount }));
  };

  const updateExpense = (id: string, patch: Omit<Expense, "id">) => {
    const old = expenses.find((e) => e.id === id);
    if (!old) return;
    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...patch, id } : e)));
    // 古い支払い方法の残高を戻してから、新しい支払い方法の残高を減らす(クレジットカードは対象外)
    if (old.paymentMethod !== "credit") adjustBalance(old.paymentMethod, old.amount);
    if (patch.paymentMethod !== "credit") adjustBalance(patch.paymentMethod, -patch.amount);
  };

  const updateIncome = (id: string, patch: Omit<Income, "id">) => {
    const old = incomes.find((i) => i.id === id);
    if (!old) return;
    setIncomes((prev) => prev.map((i) => (i.id === id ? { ...patch, id } : i)));
    adjustBalance(old.paymentMethod, -old.amount);
    adjustBalance(patch.paymentMethod, patch.amount);
  };

  const deleteExpense = (id: string) => {
    const old = expenses.find((e) => e.id === id);
    if (!old) return;
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    if (old.paymentMethod !== "credit") adjustBalance(old.paymentMethod, old.amount);
  };

  const deleteIncome = (id: string) => {
    const old = incomes.find((i) => i.id === id);
    if (!old) return;
    setIncomes((prev) => prev.filter((i) => i.id !== id));
    adjustBalance(old.paymentMethod, -old.amount);
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-gradient-to-b from-emerald-50 via-white to-white">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/70 bg-white/90 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur">
        <h1 className="text-base font-bold tracking-tight text-slate-800">{TAB_TITLES[tab]}</h1>
        <Link
          href="/"
          aria-label="スケジュールアプリへ戻る"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
            <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h3a1 1 0 001-1v-3h2v3a1 1 0 001 1h3a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
          </svg>
        </Link>
      </header>

      <main className="flex-1 overflow-y-auto px-4 pb-24 pt-4">
        {tab === "home" && <HomeTab balance={balance} incomes={incomes} expenses={expenses} />}
        {tab === "balance" && (
          <BalanceTab
            balance={balance}
            expenses={expenses}
            onUpdate={updateBalanceField}
            onUpdateExpense={updateExpense}
            onUpdateIncome={updateIncome}
            onDeleteExpense={deleteExpense}
            onDeleteIncome={deleteIncome}
          />
        )}
        {tab === "input" && <ExpenseInputTab onAddExpense={addExpense} onAddIncome={addIncome} />}
        {tab === "history" && (
          <HistoryTab
            expenses={expenses}
            incomes={incomes}
            onUpdateExpense={updateExpense}
            onUpdateIncome={updateIncome}
            onDeleteExpense={deleteExpense}
            onDeleteIncome={deleteIncome}
          />
        )}
      </main>

      <BottomNav current={tab} onChange={setTab} />
    </div>
  );
}
