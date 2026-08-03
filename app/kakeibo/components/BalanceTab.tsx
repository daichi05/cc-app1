"use client";

import { useState } from "react";
import type { Balance, PaymentMethod } from "@/lib/kakeibo/types";
import { totalBalance } from "@/lib/kakeibo/calculations";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/kakeibo/constants";

type Props = {
  balance: Balance;
  onUpdate: (method: PaymentMethod, amount: number) => void;
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

export default function BalanceTab({ balance, onUpdate }: Props) {
  const [editing, setEditing] = useState<PaymentMethod | null>(null);
  const [draft, setDraft] = useState("");

  const startEdit = (method: PaymentMethod) => {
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
        {PAYMENT_METHODS.map((method) => (
          <div key={method} className="flex items-center justify-between px-4 py-3.5">
            <span className="text-sm font-medium text-slate-600">{PAYMENT_METHOD_LABELS[method]}</span>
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
    </div>
  );
}
