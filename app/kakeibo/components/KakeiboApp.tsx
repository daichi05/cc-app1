"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_BALANCE,
  deleteExpenseRow,
  deleteIncomeRow,
  fetchBalance,
  fetchExpenses,
  fetchIncomes,
  insertExpense,
  insertIncome,
  updateExpenseRow,
  updateIncomeRow,
  upsertBalance,
  upsertCategoryRule,
} from "@/lib/kakeibo/supabaseData";
import type { AssetPaymentMethod, Balance, Category, Expense, Income } from "@/lib/kakeibo/types";
import { ruleKeywordFor, ruleMatches, type CategoryRule } from "@/lib/kakeibo/autoCategory";
import { syncExpenseToSheet, syncIncomeToSheet } from "@/lib/kakeibo/sheetSync";
import BottomNav from "./BottomNav";
import HomeTab from "./HomeTab";
import BalanceTab from "./BalanceTab";
import ExpenseInputTab from "./ExpenseInputTab";
import HistoryTab from "./HistoryTab";

export type TabKey = "home" | "balance" | "input" | "history";

type BalanceDelta = { method: AssetPaymentMethod; delta: number };

const TAB_TITLES: Record<TabKey, string> = {
  home: "ホーム",
  balance: "残高",
  input: "支出入力",
  history: "収支一覧",
};

export default function KakeiboApp() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [userId, setUserId] = useState<string | null>(null);
  const [balance, setBalance] = useState<Balance>(DEFAULT_BALANCE);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("home");

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/kakeibo/login");
        return;
      }

      const [b, e, i] = await Promise.all([
        fetchBalance(supabase, user.id),
        fetchExpenses(supabase, user.id),
        fetchIncomes(supabase, user.id),
      ]);

      if (cancelled) return;
      setUserId(user.id);
      setBalance(b);
      setExpenses(e);
      setIncomes(i);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 残高の増減は必ずこの1関数を通す(複数回に分けて呼ぶとネットワーク書き込みの順序保証がなくなるため)
  const applyBalanceDeltas = (deltas: BalanceDelta[]) => {
    setBalance((prev) => {
      const next = { ...prev };
      for (const { method, delta } of deltas) next[method] += delta;
      if (userId) void upsertBalance(supabase, userId, next);
      return next;
    });
  };

  const addExpense = (input: Omit<Expense, "id">) => {
    if (!userId) return;
    const expense: Expense = { ...input, id: crypto.randomUUID() };
    setExpenses((prev) => [expense, ...prev]);
    void insertExpense(supabase, userId, expense);
    // クレジットカードは実際の引き落としまで残高に影響しないため対象外
    if (input.paymentMethod !== "credit") {
      applyBalanceDeltas([{ method: input.paymentMethod, delta: -input.amount }]);
    }
    syncExpenseToSheet(expense);
  };

  // レシートから一度に何件も登録するとき用。残高の書き込みが1回で済むよう、増減をまとめて渡す。
  const addExpenses = (inputs: Omit<Expense, "id">[]) => {
    if (!userId || inputs.length === 0) return;
    const created: Expense[] = inputs.map((input) => ({ ...input, id: crypto.randomUUID() }));
    setExpenses((prev) => [...created, ...prev]);
    for (const expense of created) void insertExpense(supabase, userId, expense);
    const deltas: BalanceDelta[] = created
      .filter((e) => e.paymentMethod !== "credit")
      .map((e) => ({ method: e.paymentMethod as AssetPaymentMethod, delta: -e.amount }));
    if (deltas.length > 0) applyBalanceDeltas(deltas);
    for (const expense of created) syncExpenseToSheet(expense);
  };

  const addIncome = (input: Omit<Income, "id">) => {
    if (!userId) return;
    const income: Income = { ...input, id: crypto.randomUUID() };
    setIncomes((prev) => [income, ...prev]);
    void insertIncome(supabase, userId, income);
    applyBalanceDeltas([{ method: input.paymentMethod, delta: input.amount }]);
    syncIncomeToSheet(income);
  };

  const updateBalanceField = (method: AssetPaymentMethod, amount: number) => {
    setBalance((prev) => {
      const next = { ...prev, [method]: amount };
      if (userId) void upsertBalance(supabase, userId, next);
      return next;
    });
  };

  const updateExpense = (id: string, patch: Omit<Expense, "id">) => {
    if (!userId) return;
    const old = expenses.find((e) => e.id === id);
    if (!old) return;
    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...patch, id } : e)));
    void updateExpenseRow(supabase, userId, id, patch);

    // 古い支払い方法の残高を戻してから、新しい支払い方法の残高を減らす(クレジットカードは対象外)
    const deltas: BalanceDelta[] = [];
    if (old.paymentMethod !== "credit") deltas.push({ method: old.paymentMethod, delta: old.amount });
    if (patch.paymentMethod !== "credit") deltas.push({ method: patch.paymentMethod, delta: -patch.amount });
    applyBalanceDeltas(deltas);
  };

  // 確認待ちの支出のカテゴリを確定する。金額や支払い方法は変わらないので残高は触らない。
  // remember のときは「このお店は次からこのカテゴリ」のルールを保存し、
  // 今確認待ちに並んでいる同じお店の支出もまとめて確定する。
  const confirmCategory = (id: string, category: Category, remember: boolean) => {
    if (!userId) return;
    const target = expenses.find((e) => e.id === id);
    if (!target) return;

    const keyword = remember ? ruleKeywordFor(target.memo) : null;
    const toConfirm = expenses.filter(
      (e) => e.id === id || (keyword !== null && e.needsReview && ruleMatches(keyword, e.memo))
    );

    const confirmedIds = new Set(toConfirm.map((e) => e.id));
    setExpenses((prev) =>
      prev.map((e) => (confirmedIds.has(e.id) ? { ...e, category, needsReview: false } : e))
    );
    for (const e of toConfirm) {
      const { id: expenseId, ...rest } = e;
      void updateExpenseRow(supabase, userId, expenseId, { ...rest, category, needsReview: false });
    }

    if (keyword) {
      const rule: CategoryRule = { keyword, category };
      void upsertCategoryRule(supabase, userId, rule);
    }
  };

  const updateIncome = (id: string, patch: Omit<Income, "id">) => {
    if (!userId) return;
    const old = incomes.find((i) => i.id === id);
    if (!old) return;
    setIncomes((prev) => prev.map((i) => (i.id === id ? { ...patch, id } : i)));
    void updateIncomeRow(supabase, userId, id, patch);
    applyBalanceDeltas([
      { method: old.paymentMethod, delta: -old.amount },
      { method: patch.paymentMethod, delta: patch.amount },
    ]);
  };

  // 本人認証メールから入った支出を「払った」と確かめる。金額は変わらないので残高は触らない。
  const confirmPayment = (id: string) => {
    if (!userId) return;
    const target = expenses.find((e) => e.id === id);
    if (!target) return;
    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, paymentUnconfirmed: false } : e)));
    const { id: expenseId, ...rest } = target;
    void updateExpenseRow(supabase, userId, expenseId, { ...rest, paymentUnconfirmed: false });
  };

  const deleteExpense = (id: string) => {
    if (!userId) return;
    const old = expenses.find((e) => e.id === id);
    if (!old) return;
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    void deleteExpenseRow(supabase, userId, id);
    if (old.paymentMethod !== "credit") {
      applyBalanceDeltas([{ method: old.paymentMethod, delta: old.amount }]);
    }
  };

  const deleteIncome = (id: string) => {
    if (!userId) return;
    const old = incomes.find((i) => i.id === id);
    if (!old) return;
    setIncomes((prev) => prev.filter((i) => i.id !== id));
    void deleteIncomeRow(supabase, userId, id);
    applyBalanceDeltas([{ method: old.paymentMethod, delta: -old.amount }]);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace("/kakeibo/login");
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-emerald-50 via-white to-white">
        <p className="text-sm text-slate-400">読み込み中...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-gradient-to-b from-emerald-50 via-white to-white">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/70 bg-white/90 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur">
        <h1 className="text-base font-bold tracking-tight text-slate-800">{TAB_TITLES[tab]}</h1>
        <div className="flex items-center gap-1">
          <button
            onClick={handleSignOut}
            aria-label="ログアウト"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
              <path
                fillRule="evenodd"
                d="M3 4.25A2.25 2.25 0 015.25 2h5.5A2.25 2.25 0 0113 4.25v2a.75.75 0 01-1.5 0v-2a.75.75 0 00-.75-.75h-5.5a.75.75 0 00-.75.75v11.5c0 .414.336.75.75.75h5.5a.75.75 0 00.75-.75v-2a.75.75 0 011.5 0v2A2.25 2.25 0 0110.75 18h-5.5A2.25 2.25 0 013 15.75V4.25z"
                clipRule="evenodd"
              />
              <path
                fillRule="evenodd"
                d="M6 10a.75.75 0 01.75-.75h9.546l-1.048-.943a.75.75 0 111.004-1.114l2.5 2.25a.75.75 0 010 1.114l-2.5 2.25a.75.75 0 11-1.004-1.114l1.048-.943H6.75A.75.75 0 016 10z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 pb-24 pt-4">
        {tab === "home" && (
          <HomeTab userId={userId} balance={balance} incomes={incomes} expenses={expenses} onConfirmCategory={confirmCategory}
            onConfirmPayment={confirmPayment}
            onRejectPayment={deleteExpense}
          />
        )}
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
        {tab === "input" && <ExpenseInputTab onAddExpense={addExpense} onAddExpenses={addExpenses} onAddIncome={addIncome} />}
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
