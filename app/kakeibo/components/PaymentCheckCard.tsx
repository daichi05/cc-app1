"use client";

import type { Expense } from "@/lib/kakeibo/types";
import { PAYMENT_METHOD_LABELS } from "@/lib/kakeibo/constants";
import { formatMonthDayWeekdayJP } from "@/lib/kakeibo/dateUtils";
import { storeNameFromMemo } from "@/lib/kakeibo/autoCategory";

type Props = {
  pending: Expense[];
  onPaid: (id: string) => void;
  onNotPaid: (id: string) => void;
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

/**
 * 本人認証(3Dセキュア)メールから入った支出など、支払いが本当に終わったかまだ分からないものを並べる。
 * 「払った」で記録を残し、「払っていない」で記録を消す。
 */
export default function PaymentCheckCard({ pending, onPaid, onNotPaid }: Props) {
  if (pending.length === 0) return null;

  return (
    <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-sm">
      <p className="text-sm font-bold text-sky-800">支払いの確認 {pending.length}件</p>
      <p className="mt-1 text-xs text-sky-700">
        ネットでの支払いの本人認証メールから入りました。払い終えたかどうかを選んでください。
      </p>
      <ul className="mt-3 space-y-3">
        {pending.map((e) => {
          const store = storeNameFromMemo(e.memo) ?? e.memo ?? "お店の名前なし";
          return (
            <li key={e.id} className="rounded-xl bg-white p-3 shadow-sm">
              <div className="flex items-baseline justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-semibold text-slate-800">{store}</p>
                <p className="shrink-0 text-sm font-bold text-slate-800">{formatYen(e.amount)}</p>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {formatMonthDayWeekdayJP(e.date)}・{PAYMENT_METHOD_LABELS[e.paymentMethod]}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  onClick={() => onPaid(e.id)}
                  className="rounded-lg bg-sky-600 py-2 text-sm font-bold text-white transition active:scale-[0.98]"
                >
                  払った
                </button>
                <button
                  onClick={() => onNotPaid(e.id)}
                  className="rounded-lg border border-slate-200 bg-white py-2 text-sm font-medium text-slate-600 transition active:scale-[0.98]"
                >
                  払っていない
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
