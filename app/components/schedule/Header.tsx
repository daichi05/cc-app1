"use client";

import Link from "next/link";
import {
  addDays,
  formatFullDateJP,
  formatMonthDayJP,
  formatYearMonthJP,
  startOfWeek,
} from "@/lib/schedule/dateUtils";
import type { ViewMode } from "@/lib/schedule/types";

const TABS: { mode: ViewMode; label: string }[] = [
  { mode: "week", label: "週" },
  { mode: "day", label: "日" },
  { mode: "month", label: "月" },
];

type Props = {
  view: ViewMode;
  selectedDate: Date;
  onChangeView: (mode: ViewMode) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onOpenTemplate: () => void;
};

function rangeLabel(view: ViewMode, date: Date): string {
  if (view === "day") return formatFullDateJP(date);
  if (view === "month") return formatYearMonthJP(date);
  const start = startOfWeek(date);
  const end = addDays(start, 6);
  return `${formatMonthDayJP(start)} 〜 ${formatMonthDayJP(end)}`;
}

export default function Header({
  view,
  selectedDate,
  onChangeView,
  onPrev,
  onNext,
  onToday,
  onOpenTemplate,
}: Props) {
  return (
    <header
      className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/90 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur"
    >
      <div className="flex items-center justify-between">
        <h1 className="text-base font-bold tracking-tight text-slate-800">マイスケジュール</h1>
        <div className="flex items-center gap-1">
          <Link
            href="/kakeibo"
            aria-label="家計簿アプリへ"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
              <path
                fillRule="evenodd"
                d="M2.5 4A1.5 1.5 0 001 5.5V6h18v-.5A1.5 1.5 0 0017.5 4h-15zM19 8.5H1v6A1.5 1.5 0 002.5 16h15a1.5 1.5 0 001.5-1.5v-6zM3 13.25a.75.75 0 01.75-.75h1.5a.75.75 0 010 1.5h-1.5a.75.75 0 01-.75-.75z"
                clipRule="evenodd"
              />
            </svg>
          </Link>
          <button
            onClick={onOpenTemplate}
            aria-label="基本スケジュールの設定"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
              <path
                fillRule="evenodd"
                d="M8.34 1.804A1 1 0 019.32 1h1.36a1 1 0 01.98.804l.295 1.473c.497.144.971.342 1.416.588l1.25-.834a1 1 0 011.262.125l.962.962a1 1 0 01.125 1.262l-.834 1.25c.246.445.444.919.588 1.416l1.473.294a1 1 0 01.804.98v1.361a1 1 0 01-.804.98l-1.473.295a6.95 6.95 0 01-.588 1.416l.834 1.25a1 1 0 01-.125 1.262l-.962.962a1 1 0 01-1.262.125l-1.25-.834c-.445.246-.919.444-1.416.588l-.294 1.473a1 1 0 01-.98.804H9.32a1 1 0 01-.98-.804l-.295-1.473a6.95 6.95 0 01-1.416-.588l-1.25.834a1 1 0 01-1.262-.125l-.962-.962a1 1 0 01-.125-1.262l.834-1.25a6.953 6.953 0 01-.588-1.416l-1.473-.295a1 1 0 01-.804-.98V9.32a1 1 0 01.804-.98l1.473-.295c.144-.497.342-.971.588-1.416l-.834-1.25a1 1 0 01.125-1.262l.962-.962A1 1 0 015.38 3.03l1.25.834a6.957 6.957 0 011.416-.588l.295-1.473zM13 10a3 3 0 11-6 0 3 3 0 016 0z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            onClick={onPrev}
            aria-label="前へ"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 active:scale-95"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
              <path fillRule="evenodd" d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z" clipRule="evenodd" />
            </svg>
          </button>
          <span className="min-w-[8.5rem] text-center text-sm font-medium text-slate-600">
            {rangeLabel(view, selectedDate)}
          </span>
          <button
            onClick={onNext}
            aria-label="次へ"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 active:scale-95"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
              <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
        <button
          onClick={onToday}
          className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-50 active:scale-95"
        >
          今日
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {TABS.map((tab) => (
          <button
            key={tab.mode}
            onClick={() => onChangeView(tab.mode)}
            className={`rounded-lg py-1.5 text-sm font-medium transition ${
              view === tab.mode
                ? "bg-white text-accent shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </header>
  );
}
