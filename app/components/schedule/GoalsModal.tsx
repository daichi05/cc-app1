"use client";

import { useState } from "react";
import type { Goals } from "@/lib/schedule/types";
import ModalShell from "./ModalShell";

type Props = {
  goals: Goals;
  onClose: () => void;
  onSetVision: (vision: string) => void;
  onAddItem: (text: string) => void;
  onToggleItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
};

export default function GoalsModal({
  goals,
  onClose,
  onSetVision,
  onAddItem,
  onToggleItem,
  onDeleteItem,
}: Props) {
  const [vision, setVision] = useState(goals.vision);
  const [newItem, setNewItem] = useState("");

  const submitItem = () => {
    const text = newItem.trim();
    if (!text) return;
    onAddItem(text);
    setNewItem("");
  };

  return (
    <ModalShell title="在りたい姿・目標" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-500">在りたい姿</span>
          <textarea
            value={vision}
            onChange={(e) => {
              setVision(e.target.value);
              onSetVision(e.target.value);
            }}
            rows={3}
            placeholder="どんな自分でありたいか、書いてみましょう"
            className="resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-800 outline-none focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent-light"
          />
        </label>

        <div>
          <span className="text-xs font-medium text-slate-500">目標</span>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitItem();
              }}
              placeholder="達成したい目標..."
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-800 outline-none focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent-light"
            />
            <button
              onClick={submitItem}
              disabled={!newItem.trim()}
              className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              追加
            </button>
          </div>

          <ul className="mt-2 flex flex-col gap-1.5">
            {goals.items.length === 0 && (
              <li className="py-4 text-center text-xs text-slate-400">まだ目標はありません</li>
            )}
            {goals.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-2 rounded-lg border border-slate-100 bg-white px-3 py-2"
              >
                <button
                  onClick={() => onToggleItem(item.id)}
                  aria-label={item.done ? "未達成に戻す" : "達成にする"}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-transparent transition ${
                    item.done ? "border-accent bg-accent text-white" : "border-slate-300 hover:border-accent"
                  }`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3">
                    <path
                      fillRule="evenodd"
                      d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
                <span className={`flex-1 text-sm ${item.done ? "text-slate-400 line-through" : "text-slate-700"}`}>
                  {item.text}
                </span>
                <button
                  onClick={() => onDeleteItem(item.id)}
                  aria-label="削除"
                  className="text-slate-300 hover:text-red-500"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </ModalShell>
  );
}
