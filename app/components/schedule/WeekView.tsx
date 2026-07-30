"use client";

import {
  addDays,
  dateKey,
  formatMonthDayJP,
  isSameDate,
  minutesToTimeLabel,
  startOfWeek,
  weekdayJP,
} from "@/lib/schedule/dateUtils";
import type { Goals, TimeBlock } from "@/lib/schedule/types";

const VISIBLE_BLOCKS = 4;

type Props = {
  selectedDate: Date;
  getBlocksForDate: (date: Date) => TimeBlock[];
  goals: Goals;
  onOpenGoals: () => void;
  onSelectDay: (date: Date) => void;
};

export default function WeekView({
  selectedDate,
  getBlocksForDate,
  goals,
  onOpenGoals,
  onSelectDay,
}: Props) {
  const weekStart = startOfWeek(selectedDate);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const today = new Date();
  const doneCount = goals.items.filter((g) => g.done).length;

  return (
    <div className="flex flex-col gap-3">
      <button
        onClick={onOpenGoals}
        className="rounded-2xl border border-accent-light/40 bg-gradient-to-br from-accent/10 to-purple-50 p-4 text-left shadow-sm transition hover:shadow-md active:scale-[0.99]"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-accent">在りたい姿・目標</p>
        {goals.vision ? (
          <p className="mt-1 line-clamp-2 text-sm text-slate-700">{goals.vision}</p>
        ) : (
          <p className="mt-1 text-sm text-slate-400">タップして、目指したい姿や目標を書いてみましょう</p>
        )}
        {goals.items.length > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            目標 {doneCount}/{goals.items.length} 達成
          </p>
        )}
      </button>

      <div className="flex flex-col gap-2.5">
        {days.map((day) => {
          const blocks = getBlocksForDate(day).slice().sort((a, b) => a.start - b.start);
          const isToday = isSameDate(day, today);
          const isSelected = isSameDate(day, selectedDate);
          const hidden = Math.max(0, blocks.length - VISIBLE_BLOCKS);

          return (
            <button
              key={dateKey(day)}
              onClick={() => onSelectDay(day)}
              className={`rounded-2xl border bg-white p-3.5 text-left shadow-sm transition active:scale-[0.99] ${
                isSelected ? "border-accent ring-1 ring-accent-light" : "border-slate-200/70 hover:border-slate-300"
              }`}
            >
              <div className="mb-2 flex items-center gap-2">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isToday ? "bg-accent text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {weekdayJP(day)}
                </span>
                <span className="text-sm font-semibold text-slate-700">{formatMonthDayJP(day)}</span>
                {isToday && <span className="text-[11px] font-medium text-accent">今日</span>}
              </div>

              {blocks.length === 0 ? (
                <p className="text-xs text-slate-400">予定はありません</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {blocks.slice(0, VISIBLE_BLOCKS).map((block) => (
                    <span
                      key={block.id}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                        block.kind === "life"
                          ? "bg-slate-100 text-slate-600"
                          : "bg-accent/10 text-accent"
                      }`}
                    >
                      {minutesToTimeLabel(block.start)} {block.title}
                    </span>
                  ))}
                  {hidden > 0 && (
                    <span className="rounded-md bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-400">
                      +{hidden}件
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
