"use client";

import { useEffect, useRef, useState } from "react";
import { HOUR_HEIGHT, PX_PER_MIN } from "@/lib/schedule/constants";
import { dateKey } from "@/lib/schedule/dateUtils";
import type { ListItem, TimeBlock } from "@/lib/schedule/types";
import SidePanel, { DragPayload } from "./SidePanel";
import Timeline from "./Timeline";
import BlockEditModal from "./BlockEditModal";

const DEFAULT_SCROLL_HOUR = 6;
const DRAG_THRESHOLD_PX = 6;

type Track = {
  payload: DragPayload;
  startX: number;
  startY: number;
  x: number;
  y: number;
  dragging: boolean;
};

type EditTarget = { mode: "new"; start: number } | { mode: "edit"; block: TimeBlock } | null;

type Props = {
  date: Date;
  blocks: TimeBlock[];
  wants: ListItem[];
  todos: ListItem[];
  onAddWant: (text: string) => void;
  onDeleteWant: (id: string) => void;
  onAddTodo: (text: string) => void;
  onDeleteTodo: (id: string) => void;
  onToggleTodo: (id: string) => void;
  onAddBlock: (block: { title: string; start: number; end: number }) => boolean;
  onUpdateBlock: (blockId: string, patch: { title: string; start: number; end: number }) => boolean;
  onDeleteBlock: (blockId: string) => void;
  onDropItemToBlock: (title: string, desiredStart: number) => void;
};

export default function DayView({
  date,
  blocks,
  wants,
  todos,
  onAddWant,
  onDeleteWant,
  onAddTodo,
  onDeleteTodo,
  onToggleTodo,
  onAddBlock,
  onUpdateBlock,
  onDeleteBlock,
  onDropItemToBlock,
}: Props) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const trackRef = useRef<Track | null>(null);
  const [editTarget, setEditTarget] = useState<EditTarget>(null);

  useEffect(() => {
    outerRef.current?.scrollTo({ top: DEFAULT_SCROLL_HOUR * HOUR_HEIGHT });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey(date)]);

  const handleDrop = (payload: DragPayload, clientX: number, clientY: number) => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const outerRect = outer.getBoundingClientRect();
    const withinTimeline =
      clientX >= outerRect.left &&
      clientX <= outerRect.right &&
      clientY >= outerRect.top &&
      clientY <= outerRect.bottom;
    if (!withinTimeline) return;

    const innerRect = inner.getBoundingClientRect();
    const rawMinute = Math.round((clientY - innerRect.top) / PX_PER_MIN / 5) * 5;
    const minute = Math.max(0, Math.min(1410, rawMinute));
    onDropItemToBlock(payload.text, minute);
  };

  useEffect(() => {
    if (!track) return;

    const onMove = (e: PointerEvent) => {
      const prev = trackRef.current;
      if (!prev) return;
      const dx = e.clientX - prev.startX;
      const dy = e.clientY - prev.startY;
      const dragging = prev.dragging || Math.hypot(dx, dy) > DRAG_THRESHOLD_PX;
      const next: Track = { ...prev, x: e.clientX, y: e.clientY, dragging };
      trackRef.current = next;
      setTrack(next);
    };
    const onUp = (e: PointerEvent) => {
      const current = trackRef.current;
      if (current?.dragging) {
        handleDrop(current.payload, e.clientX, e.clientY);
      }
      trackRef.current = null;
      setTrack(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track !== null]);

  const handleChipPointerDown = (payload: DragPayload, e: React.PointerEvent) => {
    e.preventDefault();
    const initial: Track = { payload, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, dragging: false };
    trackRef.current = initial;
    setTrack(initial);
  };

  const isOverTimeline =
    !!track?.dragging &&
    !!outerRef.current &&
    (() => {
      const rect = outerRef.current!.getBoundingClientRect();
      return (
        track!.x >= rect.left && track!.x <= rect.right && track!.y >= rect.top && track!.y <= rect.bottom
      );
    })();

  return (
    <div>
      <SidePanel
        wants={wants}
        todos={todos}
        onAddWant={onAddWant}
        onDeleteWant={onDeleteWant}
        onAddTodo={onAddTodo}
        onDeleteTodo={onDeleteTodo}
        onToggleTodo={onToggleTodo}
        onChipPointerDown={handleChipPointerDown}
      />

      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs text-slate-400">タップして予定を追加・編集できます</p>
        <button
          onClick={() => setEditTarget({ mode: "new", start: 540 })}
          className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white transition active:scale-95"
        >
          ＋ 予定を追加
        </button>
      </div>

      <Timeline
        blocks={blocks}
        outerRef={outerRef}
        innerRef={innerRef}
        onTapBlock={(block) => setEditTarget({ mode: "edit", block })}
        onTapEmptySlot={(start) => setEditTarget({ mode: "new", start })}
        isDragActive={isOverTimeline}
      />

      {track?.dragging && (
        <div
          className="pointer-events-none fixed z-50 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white shadow-lg"
          style={{ left: track.x, top: track.y, transform: "translate(-50%, -120%)" }}
        >
          {track.payload.text}
        </div>
      )}

      {editTarget && (
        <BlockEditModal
          isNew={editTarget.mode === "new"}
          initial={
            editTarget.mode === "new"
              ? { title: "", start: editTarget.start, end: Math.min(1440, editTarget.start + 30) }
              : { title: editTarget.block.title, start: editTarget.block.start, end: editTarget.block.end }
          }
          onSave={(values) =>
            editTarget.mode === "new" ? onAddBlock(values) : onUpdateBlock(editTarget.block.id, values)
          }
          onDelete={editTarget.mode === "edit" ? () => onDeleteBlock(editTarget.block.id) : undefined}
          onClose={() => setEditTarget(null)}
        />
      )}
    </div>
  );
}
