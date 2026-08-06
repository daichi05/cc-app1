"use client";

import { useMemo, useState } from "react";
import type { AssetPaymentMethod, Balance, Expense, Income } from "@/lib/kakeibo/types";
import { sumAmount, totalBalance, type DailyEntry } from "@/lib/kakeibo/calculations";
import { ASSET_PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/kakeibo/constants";
import { formatMonthDayJP } from "@/lib/kakeibo/dateUtils";
import DetailModal from "./DetailModal";

type Props = {
  balance: Balance;
  expenses: Expense[];
  onUpdate: (method: AssetPaymentMethod, amount: number) => void;
  onUpdateExpense: (id: string, patch: Omit<Expense, "id">) => void;
  onUpdateIncome: (id: string, patch: Omit<Income, "id">) => void;
  onDeleteExpense: (id: string) => void;
  onDeleteIncome: (id: string) => void;
};

const CAPTIONS: Partial<Record<AssetPaymentMethod, string>> = {
  debit: "銀行口座残高",
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

export default function BalanceTab({
  balance,
  expenses,
  onUpdate,
  onUpdateExpense,
  onUpdateIncome,
  onDeleteExpense,
  onDeleteIncome,
}: Props) {
  const [editing, setEditing] = useState<AssetPaymentMethod | null>(null);
  const [draft, setDraft] = useState("");
  const [selectedCreditExpense, setSelectedCreditExpense] = useState<DailyEntry | null>(null);

  const creditExpenses = useMemo(
    () => expenses.filter((e) => e.paymentMethod === "credit").sort((a, b) => (a.date < b.date ? 1 : -1)),
    [expenses]
  );
  const creditTotal = sumAmount(creditExpenses);

  const startEdit = (method: AssetPaymentMethod) => {
    setEditing(method);
    setDraft(String(balance[method]));
  };

  const commit = () => {
    if (editing) {
      const value = Number(draft);
      onUpdate(editing, Number.isFinite(value) ? Math.round(value) : balance[editing]);
    }
    setEditing(null);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-emerald-600 p-5 text-white shadow-sm">
        <p className="text-xs font-medium text-emerald-100">総残高</p>
        <p className="mt-1 text-3xl font-bold tracking-tight">{formatYen(totalBalance(balance))}</p>
      </div>

      <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {ASSET_PAYMENT_METHODS.map((method) => (
          <div key={method} className="flex items-center justify-between px-4 py-3.5">
            <span>
              <span className="block text-sm font-medium text-slate-600">{PAYMENT_METHOD_LABELS[method]}</span>
              {CAPTIONS[method] && <span className="block text-[11px] text-slate-400">{CAPTIONS[method]}</span>}
            </span>
            {editing === method ? (
              <input
                autoFocus
                type="number"
                inputMode="numeric"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => e.key === "Enter" && commit()}
                className="w-28 rounded-lg border border-emerald-300 px-2 py-1 text-right text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500"
              />
            ) : (
              <button
                onClick={() => startEdit(method)}
                className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-95"
              >
                {formatYen(balance[method])}
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between px-4 py-3.5">
          <span>
            <span className="block text-sm font-medium text-slate-600">クレジットカード</span>
            <span className="block text-[11px] text-slate-400">引き落とし予定の支出</span>
          </span>
          <span className="text-sm font-semibold text-rose-500">{formatYen(creditTotal)}</span>
        </div>

        {creditExpenses.length === 0 ? (
          <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-400">記録はありません</p>
        ) : (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {creditExpenses.map((e) => (
              <button
                key={e.id}
                onClick={() => setSelectedCreditExpense({ kind: "expense", data: e })}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left transition hover:bg-slate-50"
              >
                <span className="text-xs text-slate-500">
                  {formatMonthDayJP(e.date)}・{e.category}
                  <br />
                  引き落とし予定: {e.billingDate ? formatMonthDayJP(e.billingDate) : "未定"}
                </span>
                <span className="text-sm font-semibold text-slate-800">{formatYen(e.amount)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {selectedCreditExpense && (
        <DetailModal
          entry={selectedCreditExpense}
          onClose={() => setSelectedCreditExpense(null)}
          onUpdateExpense={onUpdateExpense}
          onUpdateIncome={onUpdateIncome}
          onDeleteExpense={onDeleteExpense}
          onDeleteIncome={onDeleteIncome}
        />
      )}
    </div>
  );
}
