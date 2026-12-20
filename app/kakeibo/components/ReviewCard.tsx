"use client";

import { useState } from "react";
import type { Category, Expense } from "@/lib/kakeibo/types";
import { CATEGORIES, CATEGORY_COLORS } from "@/lib/kakeibo/categories";
import { PAYMENT_METHOD_LABELS } from "@/lib/kakeibo/constants";
import { formatMonthDayWeekdayJP } from "@/lib/kakeibo/dateUtils";
import { storeNameFromMemo } from "@/lib/kakeibo/autoCategory";

type Props = {
  pending: Expense[];
  onConfirm: (id: string, category: Category, remember: boolean) => void;
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

/**
 * 自動で入った支出のうち、カテゴリを決めきれなかったものを並べる「確認待ち」カード。
 * カテゴリのボタンを押すとその場で確定する。「次から自動で」をオンにしておくと、
 * 同じお店は次回から確認なしで入り、今並んでいる同じお店の分もまとめて確定する。
 */
export default function ReviewCard({ pending, onConfirm }: Props) {
  const [remember, setRemember] = useState(true);
  const [showAll, setShowAll] = useState(false);

  if (pending.length === 0) return null;

  const visible = showAll ? pending : pending.slice(0, 5);

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-amber-800">確認待ち {pending.length}件</p>
        <label className="flex items-center gap-1.5 text-xs text-amber-800">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-4 w-4 accent-amber-600"
          />
          同じお店は次から自動で
        </label>
      </div>
      <p className="mt-1 text-xs text-amber-700">自動で入った支出です。カテゴリを押すと確定します。</p>

      <ul className="mt-3 space-y-3">
        {visible.map((e) => {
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
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => {
                  const isGuess = c === e.category;
                  return (
                    <button
                      key={c}
                      onClick={() => onConfirm(e.id, c, remember && storeNameFromMemo(e.memo) !== null)}
                      className={
                        "rounded-full border px-2.5 py-1 text-xs font-medium transition " +
                        (isGuess
                          ? "border-transparent text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")
                      }
                      style={isGuess ? { backgroundColor: CATEGORY_COLORS[c] } : undefined}
                    >
                      {c}
                      {isGuess ? " ✓" : ""}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>

      {pending.length > 5 && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="mt-3 w-full rounded-lg py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
        >
          {showAll ? "閉じる" : `残り${pending.length - 5}件を見る`}
        </button>
      )}
    </div>
  );
}
