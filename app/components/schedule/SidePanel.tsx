"use client";

import { useState } from "react";
import type { ListItem } from "@/lib/schedule/types";

export type DragPayload = { source: "want" | "todo"; id: string; text: string };

type Props = {
  wants: ListItem[];
  todos: ListItem[];
  onAddWant: (text: string) => void;
  onDeleteWant: (id: string) => void;
  onAddTodo: (text: string) => void;
  onDeleteTodo: (id: string) => void;
  onToggleTodo: (id: string) => void;
  onChipPointerDown: (payload: DragPayload, e: React.PointerEvent) => void;
};

function AddRow({ placeholder, onAdd }: { placeholder: string; onAdd: (text: string) => void }) {
  const [value, setValue] = useState("");
  const submit = () => {
    const text = value.trim();
    if (!text) return;
    onAdd(text);
    setValue("");
  };
  return (
    <div className="flex items-center gap-1.5">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
        }}
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-base text-slate-800 placeholder:text-slate-400 outline-none focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent-light"
      />
      <button
        onClick={submit}
        disabled={!value.trim()}
        className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        追加
      </button>
    </div>
  );
}

export default function SidePanel({
  wants,
  todos,
  onAddWant,
  onDeleteWant,
  onAddTodo,
  onDeleteTodo,
  onToggleTodo,
  onChipPointerDown,
}: Props) {
  return (
    <div className="mb-3 flex flex-col gap-3">
      <section className="rounded-2xl border border-slate-200/70 bg-white p-3 shadow-sm">
        <p className="mb-2 text-xs font-semibold text-slate-500">やりたいこと（ドラッグして予定に追加）</p>
        <AddRow placeholder="時間を使いたいこと..." onAdd={onAddWant} />
        {wants.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {wants.map((item) => (
              <div
                key={item.id}
                onPointerDown={(e) => onChipPointerDown({ source: "want", id: item.id, text: item.text }, e)}
                style={{ touchAction: "none" }}
                className="group flex cursor-grab items-center gap-1 rounded-lg bg-purple-50 px-2.5 py-1.5 text-xs font-medium text-purple-700 active:cursor-grabbing"
              >
                <span>{item.text}</span>
                <button
                  onClick={() => onDeleteWant(item.id)}
                  aria-label="削除"
                  className="text-purple-300 opacity-0 transition group-hover:opacity-100 hover:text-purple-500"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200/70 bg-white p-3 shadow-sm">
        <p className="mb-2 text-xs font-semibold text-slate-500">To Do（ドラッグして予定に追加）</p>
        <AddRow placeholder="やること..." onAdd={onAddTodo} />
        {todos.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {todos.map((item) => (
              <div
                key={item.id}
                onPointerDown={(e) => onChipPointerDown({ source: "todo", id: item.id, text: item.text }, e)}
                style={{ touchAction: "none" }}
                className={`group flex cursor-grab items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium active:cursor-grabbing ${
                  item.completed ? "bg-slate-100 text-slate-400 line-through" : "bg-indigo-50 text-indigo-700"
                }`}
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleTodo(item.id);
                  }}
                  aria-label={item.completed ? "未完了に戻す" : "完了にする"}
                  className={`h-3.5 w-3.5 shrink-0 rounded-full border ${
                    item.completed ? "border-slate-300 bg-slate-300" : "border-indigo-400"
                  }`}
                />
                <span>{item.text}</span>
                <button
                  onClick={() => onDeleteTodo(item.id)}
                  aria-label="削除"
                  className="text-indigo-300 opacity-0 transition group-hover:opacity-100 hover:text-indigo-500"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
