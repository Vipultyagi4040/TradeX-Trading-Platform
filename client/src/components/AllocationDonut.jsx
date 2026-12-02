import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Wallet } from 'lucide-react';
import { formatMoneyDisplay } from '../lib/formatters.js';

const SLICE_COLORS = [
  'var(--accent)',
  'var(--profit)',
  'var(--sim-text)',
  'var(--warn-primary)',
  'var(--loss)',
  'color-mix(in srgb, var(--accent) 55%, var(--profit))',
  'var(--text-muted)',
];

function CustomTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const data = payload[0].payload;
  return (
    <div className="gd-panel rounded-xl px-3 py-2 text-xs text-content-primary shadow-xl">
      <p className="font-bold text-content-primary">{data.name}</p>
      {data.label ? <p className="text-[11px] text-content-muted">{data.label}</p> : null}
      <div className="mt-1 flex items-center justify-between gap-4 tabular-nums">
        <span className="text-content-secondary">{formatMoneyDisplay(data.value, 2)}</span>
        <span className="font-semibold text-[var(--gd-teal)]">{data.percentage}%</span>
      </div>
    </div>
  );
}

export function AllocationDonut({ slices = [], compact = false }) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);

  if (!Array.isArray(slices) || slices.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-6 text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-dashed border-[var(--gd-rim)] bg-[var(--gd-inner)] text-[var(--gd-teal)] mb-3">
          <Wallet className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-content-primary">100% Cash Allocation</p>
        <p className="mt-1 text-xs text-content-secondary max-w-xs leading-relaxed">
          You currently hold no stock positions. Asset weights will appear here after your first
          purchase.
        </p>
      </div>
    );
  }

  const chartData = slices.map((s) => ({
    name: s.symbol,
    label: s.name || s.sector,
    value: Number(s.value || 0),
    percentage: s.percentage,
    sector: s.sector,
  }));

  const chartHeight = compact ? 185 : 220;

  return (
    <div className={compact ? 'space-y-4' : 'grid gap-6 md:grid-cols-12 md:items-center'}>
      <div
        className={`w-full ${compact ? '' : 'md:col-span-5'}`}
        style={{ height: chartHeight, minHeight: chartHeight }}
      >
        <ResponsiveContainer width="100%" height={chartHeight}>
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="56%"
              outerRadius="86%"
              paddingAngle={3}
              isAnimationActive={!prefersReducedMotion}
              animationDuration={700}
            >
              {chartData.map((entry, idx) => (
                <Cell
                  key={entry.name}
                  fill={SLICE_COLORS[idx % SLICE_COLORS.length]}
                  stroke="var(--card)"
                  strokeWidth={2}
                />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul className={`space-y-2 text-xs ${compact ? '' : 'md:col-span-7'}`}>
        {slices.map((s, idx) => (
          <li
            key={s.symbol}
            className="gd-panel-subtle flex items-center justify-between gap-3 px-3 py-2 transition-colors hover:bg-[var(--gd-raised)]"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length] }}
                aria-hidden="true"
              />
              <span className="font-bold text-content-primary shrink-0">{s.symbol}</span>
              <span className="truncate text-content-muted text-[11px]">{s.sector || s.name}</span>
            </div>
            <div className="flex items-center gap-2 text-right tabular-nums shrink-0">
              <span className="font-semibold text-content-primary">
                {formatMoneyDisplay(s.value, 2)}
              </span>
              <span className="w-12 text-right text-[11px] font-medium text-content-secondary">
                {s.percentage}%
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
