"use client";

import {
  addDays,
  dateKey,
  isSameDate,
  startOfMonth,
  startOfWeek,
} from "@/lib/schedule/dateUtils";
import type { TimeBlock } from "@/lib/schedule/types";

const WEEKDAY_HEADERS = ["日", "月", "火", "水", "木", "金", "土"];

type Props = {
  selectedDate: Date;
  getBlocksForDate: (date: Date) => TimeBlock[];
  onSelectDay: (date: Date) => void;
};

export default function MonthView({ selectedDate, getBlocksForDate, onSelectDay }: Props) {
  const monthStart = startOfMonth(selectedDate);
  const gridStart = startOfWeek(monthStart);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const today = new Date();
  const currentMonth = selectedDate.getMonth();

  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-3 shadow-sm">
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400">
        {WEEKDAY_HEADERS.map((label) => (
          <div key={label} className="py-1">
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((day) => {
          const inMonth = day.getMonth() === currentMonth;
          const isToday = isSameDate(day, today);
          const isSelected = isSameDate(day, selectedDate);
          const blockCount = getBlocksForDate(day).length;
          const dotCount = Math.min(3, blockCount);

          return (
            <button
              key={dateKey(day)}
              onClick={() => onSelectDay(day)}
              className={`flex aspect-square flex-col items-center justify-center gap-0.5 rounded-lg text-sm transition active:scale-95 ${
                isSelected
                  ? "bg-accent text-white"
                  : isToday
                  ? "bg-accent/10 text-accent font-semibold"
                  : inMonth
                  ? "text-slate-700 hover:bg-slate-50"
                  : "text-slate-300"
              }`}
            >
              <span>{day.getDate()}</span>
              <span className="flex h-1.5 gap-0.5">
                {Array.from({ length: dotCount }, (_, i) => (
                  <span
                    key={i}
                    className={`h-1 w-1 rounded-full ${isSelected ? "bg-white" : "bg-accent"}`}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
