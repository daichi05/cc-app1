"use client";

import { useState } from "react";

export type StackSegment = { key: string; label: string; color: string; value: number };
export type LegendItem = { key: string; label: string; color: string };

type Props = {
  labels: string[];
  fullLabels: string[];
  bars: StackSegment[][];
  legend: LegendItem[];
  height?: number;
  formatAxisValue: (n: number) => string;
  formatValue: (n: number) => string;
};

const VIEWBOX_WIDTH = 100;

export default function BarChart({
  labels,
  fullLabels,
  bars,
  legend,
  height = 130,
  formatAxisValue,
  formatValue,
}: Props) {
  const [selected, setSelected] = useState<number | null>(null);

  const totals = bars.map((segments) => segments.reduce((sum, s) => sum + s.value, 0));
  const max = Math.max(1, ...totals);
  const barWidth = VIEWBOX_WIDTH / Math.max(labels.length, 1);

  const selectedSegments = selected !== null ? bars[selected].filter((s) => s.value > 0) : [];

  return (
    <div className="w-full">
      <div className="mb-2 min-h-[2.5rem] rounded-lg bg-slate-50 px-3 py-2">
        {selected !== null ? (
          <>
            <p className="text-xs font-semibold text-slate-600">
              {fullLabels[selected]}:{" "}
              <span className="text-sm font-bold text-slate-800">{formatValue(totals[selected])}</span>
            </p>
            {selectedSegments.length > 1 && (
              <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                {selectedSegments.map((s) => (
                  <span key={s.key} className="text-[10px] text-slate-500">
                    {s.label} {formatValue(s.value)}
                  </span>
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="text-[11px] text-slate-400">棒グラフをタップすると金額が表示されます</p>
        )}
      </div>

      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-right text-[9px] text-slate-400" style={{ height }}>
          <span>{formatAxisValue(max)}</span>
          <span>{formatAxisValue(max / 2)}</span>
          <span>0</span>
        </div>
        <div className="min-w-0 flex-1">
          <svg viewBox={`0 0 ${VIEWBOX_WIDTH} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
            <line x1={0} y1={0} x2={VIEWBOX_WIDTH} y2={0} stroke="#f1f5f9" strokeWidth={0.3} />
            <line x1={0} y1={height / 2} x2={VIEWBOX_WIDTH} y2={height / 2} stroke="#f1f5f9" strokeWidth={0.3} />
            <line x1={0} y1={height} x2={VIEWBOX_WIDTH} y2={height} stroke="#e2e8f0" strokeWidth={0.3} />
            {bars.map((segments, i) => {
              let cumulative = 0;
              const x = i * barWidth + barWidth * 0.15;
              return segments
                .filter((s) => s.value > 0)
                .map((s) => {
                  const segHeight = (s.value / max) * height;
                  const y = height - cumulative - segHeight;
                  cumulative += segHeight;
                  return (
                    <rect
                      key={s.key}
                      x={x}
                      y={y}
                      width={barWidth * 0.7}
                      height={Math.max(segHeight, 0.5)}
                      fill={s.color}
                      opacity={selected === null || selected === i ? 1 : 0.35}
                      rx={0.5}
                    />
                  );
                });
            })}
            {labels.map((_, i) => (
              <rect
                key={`hit-${i}`}
                x={i * barWidth}
                y={0}
                width={barWidth}
                height={height}
                fill="transparent"
                onClick={() => setSelected((prev) => (prev === i ? null : i))}
              />
            ))}
          </svg>
          <div className="mt-1 flex">
            {labels.map((label, i) => (
              <span
                key={i}
                className="truncate text-center text-[9px] text-slate-400"
                style={{ width: `${barWidth}%` }}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {legend.map((item) => (
          <span key={item.key} className="flex items-center gap-1 text-[11px] text-slate-500">
            <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
