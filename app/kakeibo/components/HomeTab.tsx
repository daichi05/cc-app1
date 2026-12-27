"use client";

import { useEffect, useState } from "react";
import type { Balance, Category, Expense, Income } from "@/lib/kakeibo/types";
import ReviewCard from "./ReviewCard";
import PaymentCheckCard from "./PaymentCheckCard";
import {
  expensesUpToDate,
  incomesInMonth,
  sumAmount,
  totalBalance,
} from "@/lib/kakeibo/calculations";
import { currentMonthKey, formatFullDateLabelJP, formatMonthLabelJP, todayKey } from "@/lib/kakeibo/dateUtils";

type Props = {
  userId: string | null;
  balance: Balance;
  expenses: Expense[];
  incomes: Income[];
  onConfirmCategory: (id: string, category: Category, remember: boolean) => void;
  onConfirmPayment: (id: string) => void;
  onRejectPayment: (id: string) => void;
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

const HIDDEN_TEXT = "＊＊＊＊＊円";

// 預金額を隠すかどうかは、ログインしている人ごと・この端末ごとに覚えておく。
function hideKey(userId: string | null): string {
  return `kakeibo.hideBalance.${userId ?? "guest"}`;
}

function useHideBalance(userId: string | null): [boolean, () => void] {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      setHidden(window.localStorage.getItem(hideKey(userId)) === "1");
    } catch {
      setHidden(false);
    }
  }, [userId]);

  const toggle = () => {
    setHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(hideKey(userId), next ? "1" : "0");
      } catch {
        // 保存できなくても、この画面では切り替える
      }
      return next;
    });
  };

  return [hidden, toggle];
}

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <line x1="3" y1="3" x2="21" y2="21" />}
    </svg>
  );
}

export default function HomeTab({
  userId,
  balance,
  expenses,
  incomes,
  onConfirmCategory,
  onConfirmPayment,
  onRejectPayment,
}: Props) {
  const [hidden, toggleHidden] = useHideBalance(userId);
  // 支払いの確認が先。払ったと確かめてから、カテゴリの確認待ちに並べる
  const unpaid = expenses.filter((e) => e.paymentUnconfirmed);
  const pending = expenses.filter((e) => e.needsReview && !e.paymentUnconfirmed);
  const monthKey = currentMonthKey();
  const today = todayKey();
  const monthIncome = sumAmount(incomesInMonth(incomes, monthKey));
  const monthExpenseToDate = sumAmount(expensesUpToDate(expenses, today));

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-slate-500">{formatMonthLabelJP(monthKey)}</p>

      <PaymentCheckCard pending={unpaid} onPaid={onConfirmPayment} onNotPaid={onRejectPayment} />

      <ReviewCard pending={pending} onConfirm={onConfirmCategory} />

      <div className="rounded-2xl bg-emerald-600 p-5 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-emerald-100">総残高</p>
          <button
            type="button"
            onClick={toggleHidden}
            aria-pressed={hidden}
            aria-label={hidden ? "金額を表示する" : "金額を隠す"}
            className="flex items-center gap-1 rounded-full bg-emerald-700/60 px-2.5 py-1 text-[11px] font-medium text-emerald-50 active:bg-emerald-800"
          >
            <EyeIcon open={!hidden} />
            {hidden ? "表示する" : "隠す"}
          </button>
        </div>
        <p className="mt-1 text-3xl font-bold tracking-tight">
          {hidden ? HIDDEN_TEXT : formatYen(totalBalance(balance))}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-medium text-slate-400">預金額(銀行口座)</p>
        <p className="mt-1 text-xl font-bold text-slate-800">{hidden ? HIDDEN_TEXT : formatYen(balance.debit)}</p>
        <p className="mt-1 text-[11px] text-slate-400">「残高」タブのデビットカードの金額を押すと変更できます</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-medium text-slate-400">収入(予定)</p>
        <p className="mt-1 text-xl font-bold text-slate-800">{formatYen(monthIncome)}</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-medium text-slate-400">支出({formatFullDateLabelJP(today)}時点)</p>
        <p className="mt-1 text-xl font-bold text-slate-800">{formatYen(monthExpenseToDate)}</p>
      </div>
    </div>
  );
}
