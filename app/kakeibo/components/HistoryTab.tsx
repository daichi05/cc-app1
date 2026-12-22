"use client";

import { useMemo, useState } from "react";
import type { Expense, Income } from "@/lib/kakeibo/types";
import {
  categoryTotalsForMonths,
  dailyCategoryTotalsInMonth,
  dailyTotalsInMonth,
  groupByDateDesc,
  monthKeyOf,
  monthlySummaries,
  type DailyEntry,
} from "@/lib/kakeibo/calculations";
import {
  currentMonthKey,
  daysInMonth,
  formatMonthDayWeekdayJP,
  formatMonthLabelJP,
  formatYearMonthLabelJP,
  shiftMonthKey,
} from "@/lib/kakeibo/dateUtils";
import { CATEGORIES, CATEGORY_COLORS } from "@/lib/kakeibo/categories";
import { PAYMENT_METHOD_LABELS } from "@/lib/kakeibo/constants";
import BarChart, { type LegendItem, type StackSegment } from "./BarChart";
import DetailModal from "./DetailModal";

type Props = {
  expenses: Expense[];
  incomes: Income[];
  onUpdateExpense: (id: string, patch: Omit<Expense, "id">) => void;
  onUpdateIncome: (id: string, patch: Omit<Income, "id">) => void;
  onDeleteExpense: (id: string) => void;
  onDeleteIncome: (id: string) => void;
};

type Mode = "day" | "month";
type ChartMode = "expense" | "income";

const INCOME_COLOR = "#059669";

function formatYen(amount: number): string {
  return `${amount.toLocaleString("ja-JP")}円`;
}

function formatAxisYen(amount: number): string {
  if (amount <= 0) return "0";
  return `${(amount / 10000).toLocaleString("ja-JP", { maximumFractionDigits: 1 })}万`;
}

function categoryBarsAndLegend(perPeriod: Record<string, number>[]): { bars: StackSegment[][]; legend: LegendItem[] } {
  const presentCategories = CATEGORIES.filter((c) => perPeriod.some((d) => (d[c] ?? 0) > 0));
  const bars = perPeriod.map((d) =>
    presentCategories.map((c) => ({ key: c, label: c, color: CATEGORY_COLORS[c], value: d[c] ?? 0 }))
  );
  const legend = presentCategories.map((c) => ({ key: c, label: c, color: CATEGORY_COLORS[c] }));
  return { bars, legend };
}

function incomeBarsAndLegend(values: number[]): { bars: StackSegment[][]; legend: LegendItem[] } {
  return {
    bars: values.map((v) => [{ key: "income", label: "収入", color: INCOME_COLOR, value: v }]),
    legend: [{ key: "income", label: "収入", color: INCOME_COLOR }],
  };
}

export default function HistoryTab({
  expenses,
  incomes,
  onUpdateExpense,
  onUpdateIncome,
  onDeleteExpense,
  onDeleteIncome,
}: Props) {
  const [mode, setMode] = useState<Mode>("day");
  const [chartMode, setChartMode] = useState<ChartMode>("expense");
  const [dayMonth, setDayMonth] = useState(() => currentMonthKey());
  const [selected, setSelected] = useState<DailyEntry | null>(null);
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);

  const dailyGroups = useMemo(() => {
    const grouped = groupByDateDesc(expenses, incomes);
    return Object.entries(grouped)
      .filter(([dateKey]) => monthKeyOf(dateKey) === dayMonth)
      .sort(([a], [b]) => (a < b ? 1 : -1));
  }, [expenses, incomes, dayMonth]);

  const monthly = useMemo(() => monthlySummaries(expenses, incomes), [expenses, incomes]);

  const dailyChart = useMemo(() => {
    const totalDays = daysInMonth(dayMonth);
    const labels = Array.from({ length: totalDays }, (_, i) => (i === 0 || (i + 1) % 5 === 0 ? `${i + 1}日` : ""));
    const fullLabels = Array.from({ length: totalDays }, (_, i) => `${i + 1}日`);

    if (chartMode === "expense") {
      const perDay = dailyCategoryTotalsInMonth(expenses, dayMonth, totalDays);
      return { labels, fullLabels, ...categoryBarsAndLegend(perDay) };
    }
    const { incomePerDay } = dailyTotalsInMonth(expenses, incomes, dayMonth, totalDays);
    return { labels, fullLabels, ...incomeBarsAndLegend(incomePerDay) };
  }, [expenses, incomes, chartMode, dayMonth]);

  const monthlyChart = useMemo(() => {
    const recent = monthly.slice(0, 6).slice().reverse();
    const labels = recent.map((m) => formatMonthLabelJP(m.monthKey));
    const fullLabels = recent.map((m) => formatYearMonthLabelJP(m.monthKey));

    if (chartMode === "expense") {
      const perMonth = categoryTotalsForMonths(expenses, recent.map((m) => m.monthKey));
      return { labels, fullLabels, ...categoryBarsAndLegend(perMonth) };
    }
    return { labels, fullLabels, ...incomeBarsAndLegend(recent.map((m) => m.incomeTotal)) };
  }, [monthly, expenses, chartMode]);

  const chartModeToggle = (
    <div className="mb-3 flex gap-1 rounded-lg bg-slate-100 p-1">
      <button
        onClick={() => setChartMode("expense")}
        className={`flex-1 rounded-md py-1 text-xs font-medium transition ${
          chartMode === "expense" ? "bg-white text-rose-500 shadow-sm" : "text-slate-500"
        }`}
      >
        支出
      </button>
      <button
        onClick={() => setChartMode("income")}
        className={`flex-1 rounded-md py-1 text-xs font-medium transition ${
          chartMode === "income" ? "bg-white text-emerald-600 shadow-sm" : "text-slate-500"
        }`}
      >
        収入
      </button>
    </div>
  );

  return (
    <div className="space-y-4 pb-[calc(env(safe-area-inset-bottom)+5rem)]">
      {mode === "day" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-2 py-2 shadow-sm">
            <button
              onClick={() => setDayMonth((m) => shiftMonthKey(m, -1))}
              aria-label="前の月"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 active:scale-95"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                <path fillRule="evenodd" d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z" clipRule="evenodd" />
              </svg>
            </button>
            <span className="text-sm font-semibold text-slate-700">{formatYearMonthLabelJP(dayMonth)}</span>
            <button
              onClick={() => setDayMonth((m) => shiftMonthKey(m, 1))}
              aria-label="次の月"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 active:scale-95"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" />
              </svg>
            </button>
          </div>

          {dailyGroups.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="mb-2 text-xs font-semibold text-slate-500">{formatMonthLabelJP(dayMonth)}の日別推移</p>
              {chartModeToggle}
              <BarChart
                labels={dailyChart.labels}
                fullLabels={dailyChart.fullLabels}
                bars={dailyChart.bars}
                legend={dailyChart.legend}
                formatAxisValue={formatAxisYen}
                formatValue={formatYen}
              />
            </div>
          )}
          {dailyGroups.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-400">この月の記録はありません</p>
          )}
          {dailyGroups.map(([dateKey, entries]) => (
            <div key={dateKey}>
              <p className="mb-1.5 text-xs font-semibold text-slate-400">{formatMonthDayWeekdayJP(dateKey)}</p>
              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {entries.map((entry) => (
                  <button
                    key={entry.data.id}
                    onClick={() => setSelected(entry)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          entry.kind === "expense" ? "bg-rose-50 text-rose-500" : "bg-emerald-50 text-emerald-600"
                        }`}
                      >
                        {entry.kind === "expense" ? "支出" : "収入"}
                      </span>
                      <span className="text-sm text-slate-600">
                        {entry.kind === "expense"
                          ? entry.data.category
                          : PAYMENT_METHOD_LABELS[entry.data.paymentMethod]}
                      </span>
                    </span>
                    <span
                      className={`text-sm font-bold ${
                        entry.kind === "expense" ? "text-slate-800" : "text-emerald-600"
                      }`}
                    >
                      {entry.kind === "expense" ? "-" : "+"}
                      {formatYen(entry.data.amount)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {monthly.length > 0 && (
            <div className="mb-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="mb-2 text-xs font-semibold text-slate-500">月次推移</p>
              {chartModeToggle}
              <BarChart
                labels={monthlyChart.labels}
                fullLabels={monthlyChart.fullLabels}
                bars={monthlyChart.bars}
                legend={monthlyChart.legend}
                formatAxisValue={formatAxisYen}
                formatValue={formatYen}
              />
            </div>
          )}
          {monthly.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-400">まだ記録がありません</p>
          )}
          {monthly.map((m) => (
            <div key={m.monthKey} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <button
                onClick={() => setExpandedMonth((prev) => (prev === m.monthKey ? null : m.monthKey))}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left"
              >
                <span className="text-sm font-semibold text-slate-700">{formatYearMonthLabelJP(m.monthKey)}</span>
                <span className="text-sm">
                  <span className="font-medium text-emerald-600">収入 {formatYen(m.incomeTotal)}</span>
                  <span className="mx-1.5 text-slate-300">/</span>
                  <span className="font-medium text-rose-500">支出 {formatYen(m.expenseTotal)}</span>
                </span>
              </button>
              {expandedMonth === m.monthKey && (
                <div className="space-y-1.5 border-t border-slate-100 px-4 py-3">
                  {Object.keys(m.categoryTotals).length === 0 && (
                    <p className="text-xs text-slate-400">支出の記録がありません</p>
                  )}
                  {Object.entries(m.categoryTotals)
                    .sort(([, a], [, b]) => b - a)
                    .map(([category, total]) => (
                      <div key={category} className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">{category}</span>
                        <span className="font-medium text-slate-700">{formatYen(total)}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-30 mx-auto flex w-full max-w-md justify-center px-4">
        <div className="flex gap-1 rounded-2xl border border-slate-300 bg-white p-1 shadow-lg shadow-slate-900/10">
          <button
            onClick={() => setMode("day")}
            aria-pressed={mode === "day"}
            className={`min-w-[5.5rem] rounded-xl px-6 py-2 text-base font-bold transition ${
              mode === "day" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            日
          </button>
          <button
            onClick={() => setMode("month")}
            aria-pressed={mode === "month"}
            className={`min-w-[5.5rem] rounded-xl px-6 py-2 text-base font-bold transition ${
              mode === "month" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            月
          </button>
        </div>
      </div>

      {selected && (
        <DetailModal
          entry={selected}
          onClose={() => setSelected(null)}
          onUpdateExpense={onUpdateExpense}
          onUpdateIncome={onUpdateIncome}
          onDeleteExpense={onDeleteExpense}
          onDeleteIncome={onDeleteIncome}
        />
      )}
    </div>
  );
}
