"use client";

import { useMemo, useState } from "react";
import type { Category, Expense, PaymentMethod } from "@/lib/kakeibo/types";
import { CATEGORIES, CATEGORY_COLORS } from "@/lib/kakeibo/categories";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/kakeibo/constants";
import { todayKey } from "@/lib/kakeibo/dateUtils";
import { groupByCategory, guessItemCategory, type ReceiptItem } from "@/lib/kakeibo/receipt";

type Props = {
  /** 読み取った行(読み取りに失敗したときは空で、手で足していく) */
  initialItems: ReceiptItem[];
  initialStore: string | null;
  initialDate: string | null;
  initialTax: number | null;
  receiptTotal: number | null;
  /** 履歴に残すレシートの写真(保存用の小さいもの) */
  receiptImage?: string;
  /** 読み取りがうまくいかなかったときの説明 */
  notice?: string | null;
  onConfirm: (inputs: Omit<Expense, "id">[]) => void;
  onCancel: () => void;
};

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

/**
 * レシートから読み取った品目を並べて、行ごとにジャンルを選んでから登録する画面。
 * 登録するときはジャンルごとに1件の支出にまとめる(メモには店名と品名が入る)。
 */
export default function ReceiptScan({
  initialItems,
  initialStore,
  initialDate,
  initialTax,
  receiptTotal,
  receiptImage,
  notice,
  onConfirm,
  onCancel,
}: Props) {
  const [items, setItems] = useState<ReceiptItem[]>(initialItems);
  const [store, setStore] = useState(initialStore ?? "");
  const [date, setDate] = useState(initialDate ?? todayKey());
  const [tax, setTax] = useState(initialTax ? String(initialTax) : "");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [billingDate, setBillingDate] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const taxValue = Number(tax) > 0 ? Math.round(Number(tax)) : null;
  const groups = useMemo(() => groupByCategory(items, taxValue), [items, taxValue]);
  const sum = groups.reduce((s, g) => s + g.amount, 0);

  const updateItem = (id: string, patch: Partial<ReceiptItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: string) => setItems((prev) => prev.filter((it) => it.id !== id));

  const addItem = () => {
    const id = crypto.randomUUID();
    setItems((prev) => [...prev, { id, name: "", price: 0, category: "その他" }]);
    setOpenId(id);
  };

  const setAllCategory = (category: Category) => {
    setItems((prev) => prev.map((it) => ({ ...it, category })));
  };

  const handleConfirm = () => {
    if (groups.length === 0) {
      setError("品目と金額を1つ以上入れてください");
      return;
    }
    if (groups.some((g) => g.amount <= 0)) {
      setError("値引きが大きく、金額が0円以下のジャンルがあります。ジャンルを見直してください");
      return;
    }

    const storeName = store.trim();
    const inputs: Omit<Expense, "id">[] = groups.map((g, index) => {
      const names = g.names.join("、");
      const memo = [storeName, names].filter(Boolean).join(": ").slice(0, 200);
      return {
        date,
        category: g.category,
        amount: g.amount,
        paymentMethod: method,
        billingDate: method === "credit" ? billingDate || undefined : undefined,
        // 写真は1枚を何件にも重ねて保存しないよう、最初の1件にだけ付ける
        receiptImage: index === 0 ? receiptImage : undefined,
        memo: memo || undefined,
      };
    });
    onConfirm(inputs);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-800">レシートの内容</h2>
        <button onClick={onCancel} className="text-sm font-medium text-slate-500">
          やめる
        </button>
      </div>

      {notice && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">お店</label>
          <input
            type="text"
            value={store}
            onChange={(e) => setStore(e.target.value)}
            placeholder="店名"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">日付</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-xs font-medium text-slate-500">品目とジャンル(押すと変えられます)</label>
          {items.length > 1 && (
            <select
              value=""
              onChange={(e) => e.target.value && setAllCategory(e.target.value as Category)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"
              aria-label="全部のジャンルをまとめて変える"
            >
              <option value="">全部まとめて…</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>

        <ul className="space-y-2">
          {items.map((it) => {
            const open = openId === it.id;
            return (
              <li key={it.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={it.name}
                    onChange={(e) => updateItem(it.id, { name: e.target.value })}
                    onBlur={() => {
                      // 手で足した行は、品名を入れた時点でジャンルを推測し直す
                      if (it.category === "その他" && it.name.trim()) {
                        updateItem(it.id, { category: guessItemCategory(it.name, store.trim() || null) });
                      }
                    }}
                    placeholder="品名"
                    className="min-w-0 flex-1 text-sm text-slate-800 outline-none"
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    value={it.price === 0 ? "" : it.price}
                    onChange={(e) => updateItem(it.id, { price: Math.round(Number(e.target.value) || 0) })}
                    placeholder="0"
                    className="w-20 text-right text-sm font-semibold text-slate-800 outline-none"
                    aria-label="金額"
                  />
                  <span className="text-xs text-slate-400">円</span>
                  <button
                    onClick={() => removeItem(it.id)}
                    aria-label="この行を消す"
                    className="ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-500"
                  >
                    ×
                  </button>
                </div>
                <button
                  onClick={() => setOpenId(open ? null : it.id)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[it.category] }} />
                  {it.category}
                  <span className="text-slate-400">{open ? "▲" : "▼"}</span>
                </button>
                {open && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c}
                        onClick={() => {
                          updateItem(it.id, { category: c });
                          setOpenId(null);
                        }}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          it.category === c
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <button
          onClick={addItem}
          className="mt-2 w-full rounded-xl border border-dashed border-slate-300 py-2 text-sm font-medium text-slate-500"
        >
          ＋ 行を足す
        </button>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500">外税(税抜きの値段のレシートだけ)</label>
        <div className="flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 focus-within:border-emerald-500">
          <input
            type="number"
            inputMode="numeric"
            value={tax}
            onChange={(e) => setTax(e.target.value)}
            placeholder="0"
            className="w-full text-right text-sm text-slate-800 outline-none"
          />
          <span className="ml-1 text-xs text-slate-400">円</span>
        </div>
      </div>

      <div>
        <label className="mb-2 block text-xs font-medium text-slate-500">支払い方法</label>
        <div className="grid grid-cols-3 gap-2">
          {PAYMENT_METHODS.map((m) => (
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

      {method === "credit" && (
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

      <div className="rounded-2xl bg-slate-50 p-4">
        <p className="text-xs font-medium text-slate-500">この内容で登録される支出</p>
        <ul className="mt-2 space-y-1">
          {groups.map((g) => (
            <li key={g.category} className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-slate-700">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[g.category] }} />
                {g.category}
              </span>
              <span className="font-semibold text-slate-800">{formatYen(g.amount)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-sm">
          <span className="font-medium text-slate-600">合計</span>
          <span className="font-bold text-slate-900">{formatYen(sum)}</span>
        </div>
        {receiptTotal !== null && sum !== receiptTotal && (
          <p className="mt-2 text-xs text-amber-700">
            レシートの合計は{formatYen(receiptTotal)}です。読み違いや外税がないか見てください。
          </p>
        )}
      </div>

      {error && <p className="text-sm font-medium text-rose-500">{error}</p>}

      <button
        onClick={handleConfirm}
        className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.98]"
      >
        {groups.length > 1 ? `${groups.length}件の支出として登録` : "登録"}
      </button>
    </div>
  );
}
