"use client";

import { RefObject } from "react";
import { HOUR_HEIGHT, PX_PER_MIN } from "@/lib/schedule/constants";
import { minutesToTimeLabel, pad2 } from "@/lib/schedule/dateUtils";
import type { TimeBlock } from "@/lib/schedule/types";

const HOURS = Array.from({ length: 24 }, (_, i) => i);

type Props = {
  blocks: TimeBlock[];
  outerRef: RefObject<HTMLDivElement>;
  innerRef: RefObject<HTMLDivElement>;
  onTapBlock: (block: TimeBlock) => void;
  onTapEmptySlot: (startMinutes: number) => void;
  isDragActive: boolean;
};

export default function Timeline({
  blocks,
  outerRef,
  innerRef,
  onTapBlock,
  onTapEmptySlot,
  isDragActive,
}: Props) {
  const handleBackgroundClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rawMinute = Math.round((e.clientY - rect.top) / PX_PER_MIN / 5) * 5;
    onTapEmptySlot(Math.max(0, Math.min(1410, rawMinute)));
  };

  return (
    <div
      ref={outerRef}
      className={`relative h-[54vh] overflow-y-auto rounded-2xl border bg-white shadow-sm transition-colors ${
        isDragActive ? "border-accent ring-2 ring-accent-light" : "border-slate-200/70"
      }`}
    >
      <div ref={innerRef} onClick={handleBackgroundClick} className="relative" style={{ height: HOUR_HEIGHT * 24 }}>
        {HOURS.map((h) => (
          <div key={h} className="absolute left-0 right-0 border-t border-slate-100" style={{ top: h * HOUR_HEIGHT }}>
            <span className="absolute -top-2 left-1 bg-white px-0.5 text-[10px] text-slate-300">{pad2(h)}:00</span>
          </div>
        ))}

        {blocks.map((block) => (
          <button
            key={block.id}
            onClick={(e) => {
              e.stopPropagation();
              onTapBlock(block);
            }}
            className={`absolute left-14 right-2 overflow-hidden rounded-lg border px-2 py-1 text-left transition active:scale-[0.98] ${
              block.kind === "life"
                ? "border-slate-200 bg-slate-50 text-slate-600"
                : "border-accent-light/50 bg-accent/10 text-accent"
            }`}
            style={{
              top: block.start * PX_PER_MIN,
              height: Math.max(22, (block.end - block.start) * PX_PER_MIN - 2),
            }}
          >
            <p className="truncate text-xs font-semibold">{block.title}</p>
            <p className="truncate text-[10px] opacity-70">
              {minutesToTimeLabel(block.start)} - {minutesToTimeLabel(block.end)}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
