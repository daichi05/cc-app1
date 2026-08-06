"use client";

import { useState } from "react";
import type { DailyEntry } from "@/lib/kakeibo/calculations";
import { CATEGORIES } from "@/lib/kakeibo/categories";
import { ASSET_PAYMENT_METHODS, PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/kakeibo/constants";
import { formatFullDateLabelJP, formatMonthDayWeekdayJP } from "@/lib/kakeibo/dateUtils";
import type { Category, Expense, Income, PaymentMethod } from "@/lib/kakeibo/types";

type Props = {
  entry: DailyEntry;
  onClose: () => void;
  onUpdateExpense: (id: string, patch: Omit<Expense, "id">) => void;
  onUpdateIncome: (id: string, patch: Omit<Income, "id">) => void;
  onDeleteExpense: (id: string) => void;
  onDeleteIncome: (id: string) => void;
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

export default function DetailModal({
  entry,
  onClose,
  onUpdateExpense,
  onUpdateIncome,
  onDeleteExpense,
  onDeleteIncome,
}: Props) {
  const { kind, data } = entry;
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [category, setCategory] = useState<Category | null>(kind === "expense" ? data.category : null);
  const [amount, setAmount] = useState(String(data.amount));
  const [method, setMethod] = useState<PaymentMethod>(data.paymentMethod);
  const [date, setDate] = useState(data.date);
  const [billingDate, setBillingDate] = useState(kind === "expense" ? data.billingDate ?? "" : "");
  const [memo, setMemo] = useState(data.memo ?? "");
  const [error, setError] = useState<string | null>(null);

  const methodOptions = kind === "expense" ? PAYMENT_METHODS : ASSET_PAYMENT_METHODS;

  const handleSave = () => {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("金額を正しく入力してください");
      return;
    }

    if (kind === "expense") {
      if (!category) {
        setError("ジャンルを選択してください");
        return;
      }
      onUpdateExpense(data.id, {
        date,
        category,
        amount: Math.round(numericAmount),
        paymentMethod: method,
        billingDate: method === "credit" ? billingDate || undefined : undefined,
        receiptImage: data.receiptImage,
        memo: memo.trim() || undefined,
      });
    } else {
      const assetMethod = method === "credit" ? "cash" : method;
      onUpdateIncome(data.id, {
        date,
        amount: Math.round(numericAmount),
        paymentMethod: assetMethod,
        memo: memo.trim() || undefined,
      });
    }
    onClose();
  };

  const handleDelete = () => {
    if (kind === "expense") {
      onDeleteExpense(data.id);
    } else {
      onDeleteIncome(data.id);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center">
      <div
        className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-2xl sm:rounded-3xl"
        role="dialog"
        aria-modal="true"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-800">
            {confirmingDelete ? "削除の確認" : editing ? "編集" : kind === "expense" ? "支出の詳細" : "収入の詳細"}
          </h2>
          <div className="flex items-center gap-1">
            {!editing && !confirmingDelete && (
              <>
                <button
                  onClick={() => setConfirmingDelete(true)}
                  aria-label="削除"
                  className="rounded-lg p-1.5 text-rose-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                    <path
                      fillRule="evenodd"
                      d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
                <button
                  onClick={() => setEditing(true)}
                  className="rounded-lg px-2.5 py-1 text-sm font-medium text-emerald-600 transition hover:bg-emerald-50"
                >
                  編集
                </button>
              </>
            )}
            <button
              onClick={onClose}
              aria-label="閉じる"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
              </svg>
            </button>
          </div>
        </div>

        {confirmingDelete ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {formatMonthDayWeekdayJP(data.date)}・{formatYen(data.amount)}の記録を削除します。この操作は元に戻せません。
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmingDelete(false)}
                className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-600 transition active:scale-[0.98]"
              >
                キャンセル
              </button>
              <button
                onClick={handleDelete}
                className="flex-1 rounded-xl bg-rose-500 py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.98]"
              >
                削除する
              </button>
            </div>
          </div>
        ) : !editing ? (
          <div className="space-y-3">
            <p className="text-2xl font-bold text-slate-800">
              {kind === "expense" ? "-" : "+"}
              {formatYen(data.amount)}
            </p>

            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              <div className="flex justify-between px-3 py-2.5 text-sm">
                <dt className="text-slate-400">日付</dt>
                <dd className="font-medium text-slate-700">{formatMonthDayWeekdayJP(data.date)}</dd>
              </div>
              {kind === "expense" && (
                <div className="flex justify-between px-3 py-2.5 text-sm">
                  <dt className="text-slate-400">ジャンル</dt>
                  <dd className="font-medium text-slate-700">{data.category}</dd>
                </div>
              )}
              <div className="flex justify-between px-3 py-2.5 text-sm">
                <dt className="text-slate-400">{kind === "expense" ? "支払い方法" : "入金先"}</dt>
                <dd className="font-medium text-slate-700">{PAYMENT_METHOD_LABELS[data.paymentMethod]}</dd>
              </div>
              {kind === "expense" && data.paymentMethod === "credit" && (
                <div className="flex justify-between px-3 py-2.5 text-sm">
                  <dt className="text-slate-400">引き落とし予定日</dt>
                  <dd className="font-medium text-slate-700">
                    {data.billingDate ? formatFullDateLabelJP(data.billingDate) : "未定"}
                  </dd>
                </div>
              )}
              {data.memo && (
                <div className="flex justify-between px-3 py-2.5 text-sm">
                  <dt className="text-slate-400">メモ</dt>
                  <dd className="font-medium text-slate-700">{data.memo}</dd>
                </div>
              )}
            </dl>

            {kind === "expense" && data.receiptImage && (
              // eslint-disable-next-line @next/next/no-img-element -- base64 preview, not a next/image candidate
              <img
                src={data.receiptImage}
                alt="レシート画像"
                className="w-full rounded-xl border border-slate-200 object-contain"
              />
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {kind === "expense" && (
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-500">ジャンル</label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c}
                      onClick={() => setCategory(c)}
                      className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                        category === c
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="mb-2 block text-xs font-medium text-slate-500">金額</label>
              <div className="flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2.5 focus-within:border-emerald-500">
                <input
                  type="number"
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full text-right text-lg font-semibold text-slate-800 outline-none"
                />
                <span className="ml-1 text-sm text-slate-400">円</span>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-slate-500">
                {kind === "expense" ? "支払い方法" : "入金先"}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {methodOptions.map((m) => (
                  <button
                    key={m}
                    onClick={() => setMethod(m)}
                    className={`rounded-lg border py-2 text-xs font-medium transition ${
                      method === m
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {PAYMENT_METHOD_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-slate-500">日付</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500"
              />
            </div>

            {kind === "expense" && method === "credit" && (
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-500">引き落とし予定日(任意)</label>
                <input
                  type="date"
                  value={billingDate}
                  onChange={(e) => setBillingDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="mb-2 block text-xs font-medium text-slate-500">メモ(任意)</label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500"
              />
            </div>

            {error && <p className="text-sm font-medium text-rose-500">{error}</p>}

            <div className="flex gap-2">
              <button
                onClick={() => setEditing(false)}
                className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-600 transition active:scale-[0.98]"
              >
                キャンセル
              </button>
              <button
                onClick={handleSave}
                className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.98]"
              >
                保存
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
