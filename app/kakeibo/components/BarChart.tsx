type Series = {
  name: string;
  color: string;
  values: number[];
};

type Props = {
  labels: string[];
  series: Series[];
  height?: number;
};

const VIEWBOX_WIDTH = 100;
const BOTTOM_MARGIN = 14;

export default function BarChart({ labels, series, height = 120 }: Props) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const groupWidth = VIEWBOX_WIDTH / Math.max(labels.length, 1);
  const barWidth = groupWidth / (series.length + 1);
  const plotHeight = height - BOTTOM_MARGIN;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${VIEWBOX_WIDTH} ${height}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height }}
      >
        <line x1={0} y1={plotHeight} x2={VIEWBOX_WIDTH} y2={plotHeight} stroke="#e2e8f0" strokeWidth={0.3} />
        {labels.map((_, i) =>
          series.map((s, si) => {
            const value = s.values[i] ?? 0;
            const barHeight = (value / max) * (plotHeight - 4);
            const x = i * groupWidth + si * barWidth + barWidth * 0.15;
            const y = plotHeight - barHeight;
            return (
              <rect
                key={`${i}-${si}`}
                x={x}
                y={y}
                width={barWidth * 0.7}
                height={Math.max(barHeight, value > 0 ? 0.5 : 0)}
                fill={s.color}
                rx={0.6}
              />
            );
          })
        )}
      </svg>
      <div className="mt-1 flex">
        {labels.map((label, i) => (
          <span
            key={i}
            className="truncate text-center text-[9px] text-slate-400"
            style={{ width: `${groupWidth}%` }}
          >
            {label}
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex gap-3">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1 text-[11px] text-slate-500">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}
