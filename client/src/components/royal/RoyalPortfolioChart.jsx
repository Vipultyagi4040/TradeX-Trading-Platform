import { useId, useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoneyDisplay } from '../../lib/formatters.js';

const RANGES = ['1W', '1M', '3M', 'ALL'];

function formatShortDate(point) {
  if (point?.date) return point.date;
  const raw = point?.timestamp || point?.time;
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function normalizeChartData(points, fallbackValue) {
  if (Array.isArray(points) && points.length >= 2) {
    return points.map((p, idx) => ({
      label: formatShortDate(p) || `T${idx + 1}`,
      value: Number(p.totalValue ?? p.value ?? fallbackValue ?? 100000),
    }));
  }
  const safeVal = Number(fallbackValue ?? 100000);
  return [
    { label: 'Start', value: safeVal },
    { label: 'Now', value: safeVal },
  ];
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: 'rgba(18, 14, 26, 0.94)',
        border: '1px solid rgba(147, 18, 255, 0.45)',
        borderRadius: '8px',
        padding: '8px 12px',
        fontSize: '12px',
        color: '#f7f7f8',
      }}
    >
      <div style={{ color: '#8b8988', marginBottom: '2px' }}>{label}</div>
      <div style={{ fontWeight: 600 }}>{formatMoneyDisplay(payload[0].value, 2)}</div>
    </div>
  );
}

export function RoyalPortfolioChart({
  points,
  fallbackValue,
  range = '1M',
  onRangeChange,
  isLoading,
  isError,
  reducedMotion,
  onRetry,
}) {
  const gradId = useId();
  const data = useMemo(() => normalizeChartData(points, fallbackValue), [points, fallbackValue]);

  return (
    <div className="rv-card rv-chart rv-a" style={{ '--d': '1.6s' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <span className="rv-card-label">Portfolio &amp; P&amp;L dynamics</span>
        {onRangeChange ? (
          <div style={{ display: 'inline-flex', gap: '4px' }} role="group" aria-label="Chart range">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRangeChange(r)}
                aria-pressed={range === r}
                style={{
                  border: 0,
                  borderRadius: '6px',
                  padding: '3px 8px',
                  fontSize: '11px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  background:
                    range === r ? 'rgba(147, 18, 255, 0.35)' : 'rgba(255, 255, 255, 0.05)',
                  color: range === r ? '#f7f7f8' : '#8b8988',
                }}
              >
                {r}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-label="Loading portfolio chart"
          style={{
            height: '230px',
            borderRadius: '8px',
            background: 'rgba(147, 18, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#8b8988',
            fontSize: '13px',
          }}
        >
          Loading portfolio performance…
        </div>
      ) : null}

      {!isLoading && isError ? (
        <div
          role="alert"
          style={{
            height: '230px',
            borderRadius: '8px',
            background: 'rgba(240, 59, 42, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            color: '#f03b2a',
            fontSize: '13px',
          }}
        >
          <span>Unable to load portfolio chart.</span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="rv-pill d"
              style={{ padding: '6px 14px', fontSize: '12px' }}
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : null}

      {!isLoading && !isError ? (
        <div style={{ width: '100%', height: '230px' }}>
          <ResponsiveContainer
            width="100%"
            height={230}
            initialDimension={{ width: 560, height: 230 }}
          >
            <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#9312ff" stopOpacity={0.6} />
                  <stop offset="100%" stopColor="#9312ff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="label" hide />
              <YAxis hide domain={['dataMin - 250', 'dataMax + 250']} />
              <Tooltip content={<ChartTooltip />} />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#b366ff"
                strokeWidth={2.5}
                fill={`url(#${gradId})`}
                isAnimationActive={!reducedMotion}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </div>
  );
}
