"use client";

import { useState } from "react";
import { minutesToTimeLabel } from "@/lib/schedule/dateUtils";
import type { TimeBlock } from "@/lib/schedule/types";
import ModalShell from "./ModalShell";
import BlockEditModal from "./BlockEditModal";

type Props = {
  template: TimeBlock[];
  onClose: () => void;
  onAdd: (block: { title: string; start: number; end: number }) => boolean;
  onUpdate: (id: string, patch: { title: string; start: number; end: number }) => boolean;
  onDelete: (id: string) => void;
};

type Editing = { mode: "new" } | { mode: "edit"; block: TimeBlock } | null;

export default function TemplateEditModal({ template, onClose, onAdd, onUpdate, onDelete }: Props) {
  const [editing, setEditing] = useState<Editing>(null);
  const sorted = [...template].sort((a, b) => a.start - b.start);

  return (
    <>
      <ModalShell title="基本スケジュールの設定" onClose={onClose}>
        <p className="mb-3 text-xs text-slate-400">
          毎日の初期スケジュールです。まだ編集していない日には、ここで設定した内容が反映されます。
        </p>

        <div className="flex flex-col gap-1.5">
          {sorted.map((block) => (
            <button
              key={block.id}
              onClick={() => setEditing({ mode: "edit", block })}
              className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-3 py-2.5 text-left transition hover:border-slate-200"
            >
              <span className="text-sm font-medium text-slate-700">{block.title}</span>
              <span className="text-xs text-slate-400">
                {minutesToTimeLabel(block.start)} - {minutesToTimeLabel(block.end)}
              </span>
            </button>
          ))}
        </div>

        <button
          onClick={() => setEditing({ mode: "new" })}
          className="mt-3 w-full rounded-xl border border-dashed border-slate-300 py-2.5 text-sm font-medium text-slate-500 transition hover:border-accent hover:text-accent"
        >
          ＋ 項目を追加
        </button>
      </ModalShell>

      {editing && (
        <BlockEditModal
          isNew={editing.mode === "new"}
          initial={editing.mode === "new" ? { title: "", start: 480, end: 510 } : editing.block}
          onSave={(values) => (editing.mode === "new" ? onAdd(values) : onUpdate(editing.block.id, values))}
          onDelete={editing.mode === "edit" ? () => onDelete(editing.block.id) : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
