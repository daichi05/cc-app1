"use client";

import { useState } from "react";
import { minutesToTimeLabel, timeLabelToMinutes } from "@/lib/schedule/dateUtils";
import ModalShell from "./ModalShell";

type Initial = { title: string; start: number; end: number };

type Props = {
  isNew: boolean;
  initial: Initial;
  onSave: (values: Initial) => boolean;
  onDelete?: () => void;
  onClose: () => void;
};

export default function BlockEditModal({ isNew, initial, onSave, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [startLabel, setStartLabel] = useState(minutesToTimeLabel(initial.start));
  const [endLabel, setEndLabel] = useState(minutesToTimeLabel(initial.end));
  const [error, setError] = useState("");

  const handleSave = () => {
    const text = title.trim();
    if (!text) {
      setError("タイトルを入力してください");
      return;
    }
    const start = timeLabelToMinutes(startLabel);
    const end = timeLabelToMinutes(endLabel);
    if (end <= start) {
      setError("終了時刻は開始時刻より後にしてください");
      return;
    }
    const ok = onSave({ title: text, start, end });
    if (!ok) {
      setError("他の予定と時間が重なっています");
      return;
    }
    onClose();
  };

  return (
    <ModalShell title={isNew ? "予定を追加" : "予定を編集"} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-500">タイトル</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例: ジム、読書"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-800 outline-none focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent-light"
          />
        </label>

        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-xs font-medium text-slate-500">開始</span>
            <input
              type="time"
              value={startLabel}
              onChange={(e) => setStartLabel(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-800 outline-none focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent-light"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-xs font-medium text-slate-500">終了</span>
            <input
              type="time"
              value={endLabel}
              onChange={(e) => setEndLabel(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-800 outline-none focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent-light"
            />
          </label>
        </div>

        {error && <p className="text-xs text-red-500">{error}</p>}

        <div className="mt-1 flex gap-2">
          {!isNew && onDelete && (
            <button
              onClick={() => {
                onDelete();
                onClose();
              }}
              className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-medium text-red-500 transition hover:bg-red-50 active:scale-95"
            >
              削除
            </button>
          )}
          <button
            onClick={handleSave}
            className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-600 active:scale-95"
          >
            保存
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
