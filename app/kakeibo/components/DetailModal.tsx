"use client";

import type { DailyEntry } from "@/lib/kakeibo/calculations";
import { PAYMENT_METHOD_LABELS } from "@/lib/kakeibo/constants";
import { formatFullDateLabelJP, formatMonthDayWeekdayJP } from "@/lib/kakeibo/dateUtils";

type Props = {
  entry: DailyEntry;
  onClose: () => void;
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

export default function DetailModal({ entry, onClose }: Props) {
  const { kind, data } = entry;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center">
      <div
        className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-2xl sm:rounded-3xl"
        role="dialog"
        aria-modal="true"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-800">{kind === "expense" ? "支出の詳細" : "収入の詳細"}</h2>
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
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.receiptImage}
              alt="レシート画像"
              className="w-full rounded-xl border border-slate-200 object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}
