"use client";

import { useRef, useState } from "react";
import type { Category, Expense, Income, PaymentMethod } from "@/lib/kakeibo/types";
import { CATEGORIES } from "@/lib/kakeibo/categories";
import { ASSET_PAYMENT_METHODS, PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/kakeibo/constants";
import { todayKey } from "@/lib/kakeibo/dateUtils";
import { fileToCompressedDataUrl, fileToReadableReceipt } from "@/lib/kakeibo/imageUtils";
import { sanitizeReadResult, toReceiptItems, type ReceiptItem } from "@/lib/kakeibo/receipt";
import ReceiptScan from "./ReceiptScan";

type Props = {
  onAddExpense: (input: Omit<Expense, "id">) => void;
  onAddExpenses: (inputs: Omit<Expense, "id">[]) => void;
  onAddIncome: (input: Omit<Income, "id">) => void;
};

type EntryType = "expense" | "income";

type ScanState = {
  items: ReceiptItem[];
  store: string | null;
  date: string | null;
  tax: number | null;
  total: number | null;
  image?: string;
  notice: string | null;
};

const READ_ERROR_NOTICES: Record<string, string> = {
  not_configured: "写真から読み取る準備がまだできていません。下で品目を手で入れて登録できます。",
  unauthorized: "ログインが切れています。いったんログインし直してください。",
  rate_limited: "無料で読み取れる回数の上限に達しました。少し時間をおいて撮り直すか、下で手で入れてください。",
};

export default function ExpenseInputTab({ onAddExpense, onAddExpenses, onAddIncome }: Props) {
  const [entryType, setEntryType] = useState<EntryType>("expense");
  const [category, setCategory] = useState<Category | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [date, setDate] = useState(todayKey());
  const [billingDate, setBillingDate] = useState("");
  const [memo, setMemo] = useState("");
  const [receiptImage, setReceiptImage] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [scan, setScan] = useState<ScanState | null>(null);

  const methodOptions = entryType === "expense" ? PAYMENT_METHODS : ASSET_PAYMENT_METHODS;

  const resetForm = () => {
    setCategory(null);
    setAmount("");
    setMethod("cash");
    setDate(todayKey());
    setBillingDate("");
    setMemo("");
    setReceiptImage(undefined);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const switchEntryType = (next: EntryType) => {
    setEntryType(next);
    // クレジットカードは収入の入金先として選べないため、切り替え時にリセットする
    if (next === "income" && method === "credit") {
      setMethod("cash");
    }
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    try {
      setReceiptImage(await fileToCompressedDataUrl(file));
    } catch {
      setError("画像の読み込みに失敗しました");
    }
  };

  // レシートを撮ったら、読み取り用(大きめ)と保存用(小さめ)の2つに縮めて、読み取りを頼む
  const handleScanFile = async (file: File | null) => {
    if (scanInputRef.current) scanInputRef.current.value = "";
    if (!file) return;
    setScanning(true);
    setError(null);
    let image: string | undefined;
    try {
      const [readable, small] = await Promise.all([fileToReadableReceipt(file), fileToCompressedDataUrl(file)]);
      image = small;
      const res = await fetch("/api/receipt-read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: readable }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; result?: unknown } | null;
      const result = json?.ok ? sanitizeReadResult(json.result) : null;
      if (result && result.lines.length > 0) {
        setScan({
          items: toReceiptItems(result),
          store: result.store,
          date: result.date,
          tax: result.tax,
          total: result.total,
          image,
          notice: null,
        });
      } else {
        const code = json?.error ?? "";
        setScan({
          items: [],
          store: result?.store ?? null,
          date: result?.date ?? null,
          tax: null,
          total: result?.total ?? null,
          image,
          notice:
            READ_ERROR_NOTICES[code] ??
            "品目をうまく読み取れませんでした。明るい場所でレシート全体を撮り直すか、下で手で入れてください。",
        });
      }
    } catch {
      setScan({
        items: [],
        store: null,
        date: null,
        tax: null,
        total: null,
        image,
        notice: "読み取りに失敗しました。通信状況を確かめて撮り直すか、下で手で入れてください。",
      });
    } finally {
      setScanning(false);
    }
  };

  if (scan) {
    return (
      <ReceiptScan
        initialItems={scan.items}
        initialStore={scan.store}
        initialDate={scan.date}
        initialTax={scan.tax}
        receiptTotal={scan.total}
        receiptImage={scan.image}
        notice={scan.notice}
        onCancel={() => setScan(null)}
        onConfirm={(inputs) => {
          onAddExpenses(inputs);
          setScan(null);
          setToast(inputs.length > 1 ? `${inputs.length}件の支出を登録しました` : "支出を登録しました");
          setTimeout(() => setToast(null), 2000);
        }}
      />
    );
  }

  const handleSubmit = () => {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("金額を正しく入力してください");
      return;
    }

    if (entryType === "expense") {
      if (!category) {
        setError("ジャンルを選択してください");
        return;
      }
      onAddExpense({
        date,
        category,
        amount: Math.round(numericAmount),
        paymentMethod: method,
        billingDate: method === "credit" ? billingDate || undefined : undefined,
        receiptImage,
        memo: memo.trim() || undefined,
      });
      setToast("支出を登録しました");
    } else {
      const assetMethod = method === "credit" ? "cash" : method;
      onAddIncome({
        date,
        amount: Math.round(numericAmount),
        paymentMethod: assetMethod,
        memo: memo.trim() || undefined,
      });
      setToast("収入を登録しました");
    }

    setError(null);
    resetForm();
    setTimeout(() => setToast(null), 2000);
  };

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold text-slate-800">本日の支出</h2>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        <button
          onClick={() => switchEntryType("expense")}
          className={`rounded-lg py-2 text-sm font-medium transition ${
            entryType === "expense" ? "bg-white text-emerald-600 shadow-sm" : "text-slate-500"
          }`}
        >
          支出
        </button>
        <button
          onClick={() => switchEntryType("income")}
          className={`rounded-lg py-2 text-sm font-medium transition ${
            entryType === "income" ? "bg-white text-emerald-600 shadow-sm" : "text-slate-500"
          }`}
        >
          収入
        </button>
      </div>

      {entryType === "expense" && (
        <div>
          <input
            ref={scanInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => handleScanFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />
          <button
            onClick={() => scanInputRef.current?.click()}
            disabled={scanning}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-3 text-sm font-bold text-emerald-700 transition active:scale-[0.98] disabled:opacity-60"
          >
            {scanning ? "レシートを読み取り中…" : "📷 レシートを撮って読み取る"}
          </button>
          <p className="mt-1 text-center text-xs text-slate-400">品目ごとにジャンルを選んでから登録できます</p>
        </div>
      )}

      {entryType === "expense" && (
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
            placeholder="0"
            className="w-full text-right text-lg font-semibold text-slate-800 outline-none"
          />
          <span className="ml-1 text-sm text-slate-400">円</span>
        </div>
      </div>

      <div>
        <label className="mb-2 block text-xs font-medium text-slate-500">
          {entryType === "expense" ? "支払い方法" : "入金先"}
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

      {entryType === "expense" && method === "credit" && (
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

      {entryType === "expense" && (
        <div>
          <label className="mb-2 block text-xs font-medium text-slate-500">レシート</label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-emerald-700 hover:file:bg-emerald-100"
          />
          {receiptImage && (
            <div className="relative mt-2 inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element -- base64 preview, not a next/image candidate */}
              <img src={receiptImage} alt="レシートプレビュー" className="h-28 w-28 rounded-lg object-cover" />
              <button
                onClick={() => setReceiptImage(undefined)}
                aria-label="レシート画像を削除"
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-xs text-white shadow"
              >
                ×
              </button>
            </div>
          )}
        </div>
      )}

      <div>
        <label className="mb-2 block text-xs font-medium text-slate-500">メモ(任意)</label>
        <input
          type="text"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          placeholder="店名など"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500"
        />
      </div>

      {error && <p className="text-sm font-medium text-rose-500">{error}</p>}

      <button
        onClick={handleSubmit}
        className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.98]"
      >
        登録
      </button>

      {toast && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm font-medium text-emerald-700">
          {toast}
        </p>
      )}
    </div>
  );
}
