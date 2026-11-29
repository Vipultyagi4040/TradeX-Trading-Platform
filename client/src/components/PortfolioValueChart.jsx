import { useId, useMemo, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatMoneyDisplay } from '../lib/formatters.js';

const TIMEFRAMES = ['1D', '1W', '1M', '3M', '6M', '1Y', 'ALL'];
const WIDTH = 640;
const HEIGHT = 210;
const PADDING_X = 12;
const PADDING_TOP = 18;
const PADDING_BOTTOM = 26;
const USABLE_WIDTH = WIDTH - PADDING_X * 2;
const USABLE_HEIGHT = HEIGHT - PADDING_TOP - PADDING_BOTTOM;

function computeDomain(values) {
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const rawSpread = maxVal - minVal;

  if (rawSpread < 0.01) {
    const pad = Math.max(250, Math.abs(minVal) * 0.005);
    return { domainMin: minVal - pad, domainMax: maxVal + pad, isFlat: true };
  }

  const pad = rawSpread * 0.14;
  return { domainMin: minVal - pad, domainMax: maxVal + pad, isFlat: false };
}

function computeSvgCoords(points, domainMin, domainMax) {
  const rangeVal = domainMax - domainMin || 1;
  return points.map((p, i) => {
    const x = PADDING_X + (i / Math.max(1, points.length - 1)) * USABLE_WIDTH;
    const y =
      PADDING_TOP + USABLE_HEIGHT - ((Number(p.value) - domainMin) / rangeVal) * USABLE_HEIGHT;
    return { x, y, point: p };
  });
}

function computeSvgPaths(coords) {
  if (coords.length === 0) return { lineD: '', areaD: '' };
  const lineD = coords.reduce((acc, c, i) => {
    return i === 0
      ? `M ${c.x.toFixed(1)},${c.y.toFixed(1)}`
      : `${acc} L ${c.x.toFixed(1)},${c.y.toFixed(1)}`;
  }, '');
  const bottomY = HEIGHT - PADDING_BOTTOM;
  const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)},${bottomY} L ${coords[0].x.toFixed(1)},${bottomY} Z`;
  return { lineD, areaD };
}

function resolvePoints(performance, fallbackValue) {
  if (performance && Array.isArray(performance.points) && performance.points.length >= 2) {
    return performance.points;
  }
  const baseVal = Number(
    performance?.points?.[0]?.value ?? performance?.currentValue ?? fallbackValue ?? 100000,
  );
  const safeVal = Number.isFinite(baseVal) ? baseVal : 100000;
  return [
    { time: Date.now() - 86400000, value: safeVal, date: 'Baseline' },
    { time: Date.now(), value: safeVal, date: 'Current' },
  ];
}

function formatAxisMoney(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '';
  if (Math.abs(num) >= 1_000_000) return `$${(num / 1_000_000).toFixed(2)}M`;
  if (Math.abs(num) >= 1_000) return `$${(num / 1_000).toFixed(1)}k`;
  return `$${num.toFixed(0)}`;
}

function PortfolioChartHeader({
  activePoint,
  displayVal,
  isUp,
  totalChange,
  totalChangePct,
  range,
  onRangeChange,
  showValue,
  isFlat,
}) {
  const dateLabel = activePoint ? activePoint.date : `Portfolio Equity (${range})`;
  const prefix = totalChange > 0 ? '+' : '';
  const colorClass =
    totalChange === 0 ? 'text-content-muted' : isUp ? 'text-gain-text' : 'text-loss-text';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <p className="text-xs font-medium text-content-secondary">{dateLabel}</p>
          {isFlat ? (
            <span className="rounded-full border border-brand-border bg-sim-surface px-2.5 py-0.5 text-[10px] font-semibold text-sim-text">
              Flat baseline — updates after trades
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-2.5 tabular-nums">
          {showValue ? (
            <span className="font-display text-2xl font-bold tracking-tight text-content-primary">
              {formatMoneyDisplay(displayVal, 2)}
            </span>
          ) : null}
          <div className={`inline-flex items-center gap-1 text-xs font-semibold ${colorClass}`}>
            {isUp ? (
              <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {prefix}
              {formatMoneyDisplay(totalChange, 2)}
              {totalChangePct !== null ? ` (${totalChange > 0 ? '+' : ''}${totalChangePct}%)` : ''}
            </span>
          </div>
        </div>
      </div>

      <div
        role="group"
        aria-label="Portfolio performance range"
        className="flex items-center gap-0.5 rounded-full liquid-glass-subtle p-0.5"
      >
        {TIMEFRAMES.map((tf) => (
          <button
            key={tf}
            type="button"
            onClick={() => onRangeChange?.(tf)}
            aria-pressed={range === tf}
            className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-all ${
              range === tf
                ? 'royal-btn-primary bg-brand text-white shadow-sm'
                : 'text-content-secondary hover:bg-[var(--glass-bg-hover)] hover:text-content-primary'
            }`}
          >
            {tf}
          </button>
        ))}
      </div>
    </div>
  );
}

function PortfolioSvgView({
  coords,
  points,
  domainMin,
  domainMax,
  isUp,
  gradientId,
  activePoint,
  hoverIndex,
  isLoading,
  onMouseMove,
  onMouseLeave,
}) {
  const { lineD, areaD } = computeSvgPaths(coords);
  const strokeColor = 'var(--chart-line)';
  const fillColor = 'var(--chart-fill)';
  const markerStroke = isUp ? 'var(--profit)' : 'var(--loss)';
  const activeCoord = activePoint && coords[hoverIndex] ? coords[hoverIndex] : null;
  const startLabel = points[0]?.date || '';
  const endLabel = points[points.length - 1]?.date || '';
  const midY = PADDING_TOP + USABLE_HEIGHT / 2;
  const bottomY = HEIGHT - PADDING_BOTTOM;

  return (
    <div className="space-y-1">
      <div
        className="relative h-52 w-full cursor-crosshair select-none"
        onMouseMove={onMouseMove}
        onMouseLeave={onMouseLeave}
      >
        {isLoading ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-app-surface-glass backdrop-blur-xs text-xs text-content-muted">
            <span>Loading performance curve...</span>
          </div>
        ) : null}

        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="Portfolio equity history line chart"
          className="h-full w-full overflow-visible"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillColor} stopOpacity="0.52" />
              <stop offset="100%" stopColor={fillColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          <line
            x1={PADDING_X}
            y1={midY}
            x2={WIDTH - PADDING_X}
            y2={midY}
            stroke="var(--chart-grid)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1={PADDING_X}
            y1={bottomY}
            x2={WIDTH - PADDING_X}
            y2={bottomY}
            stroke="var(--chart-grid)"
            strokeWidth="1"
          />

          <text x={PADDING_X} y={PADDING_TOP - 4} fill="var(--text-muted)" fontSize="10">
            {formatAxisMoney(domainMax)}
          </text>
          <text x={PADDING_X} y={bottomY - 4} fill="var(--text-muted)" fontSize="10">
            {formatAxisMoney(domainMin)}
          </text>

          {areaD ? <path d={areaD} fill={`url(#${gradientId})`} /> : null}
          {lineD ? (
            <path
              d={lineD}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength="1"
              className="chart-line-draw"
            />
          ) : null}

          {activeCoord ? (
            <g>
              <line
                x1={activeCoord.x}
                y1={PADDING_TOP}
                x2={activeCoord.x}
                y2={bottomY}
                stroke="var(--accent)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="4.5"
                fill="var(--card)"
                stroke={markerStroke}
                strokeWidth="2.5"
              />
            </g>
          ) : null}
        </svg>
      </div>

      <div className="flex items-center justify-between px-1 text-[11px] text-content-muted tabular-nums">
        <span>{startLabel}</span>
        <span>{endLabel}</span>
      </div>
    </div>
  );
}

function resolvePortfolioChartSummary(performance, values, points, hoverIndex) {
  const startVal = Number(performance?.startValue ?? values[0] ?? 0);
  const currentVal = Number(performance?.currentValue ?? values[values.length - 1] ?? 0);
  const totalChange = currentVal - startVal;
  const totalChangePct = startVal > 0 ? ((totalChange / startVal) * 100).toFixed(2) : null;
  const activePoint = hoverIndex !== null && points[hoverIndex] ? points[hoverIndex] : null;
  const displayVal = activePoint ? Number(activePoint.value) : currentVal;

  return {
    totalChange,
    totalChangePct,
    isUp: totalChange >= 0,
    activePoint,
    displayVal,
  };
}

export function PortfolioValueChart({
  performance,
  fallbackValue = null,
  range = '1M',
  onRangeChange,
  isLoading = false,
  showValue = true,
  className = '',
}) {
  const gradientId = useId();
  const [hoverIndex, setHoverIndex] = useState(null);

  const points = useMemo(
    () => resolvePoints(performance, fallbackValue),
    [performance, fallbackValue],
  );
  const values = useMemo(() => points.map((p) => Number(p.value || 0)), [points]);
  const { domainMin, domainMax, isFlat } = useMemo(() => computeDomain(values), [values]);

  const { totalChange, totalChangePct, isUp, activePoint, displayVal } =
    resolvePortfolioChartSummary(performance, values, points, hoverIndex);

  const coords = useMemo(
    () => computeSvgCoords(points, domainMin, domainMax),
    [points, domainMin, domainMax],
  );

  function handleMouseMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const widthPx = rect.width || WIDTH;
    const mouseX = ((e.clientX - rect.left) / widthPx) * WIDTH;
    const ratio = Math.max(0, Math.min(1, (mouseX - PADDING_X) / USABLE_WIDTH));
    const idx = Math.round(ratio * (points.length - 1));
    setHoverIndex(idx);
  }

  return (
    <div className={`space-y-3 ${className}`}>
      <PortfolioChartHeader
        activePoint={activePoint}
        displayVal={displayVal}
        isUp={isUp}
        totalChange={totalChange}
        totalChangePct={totalChangePct}
        range={range}
        onRangeChange={onRangeChange}
        showValue={showValue}
        isFlat={isFlat}
      />
      <PortfolioSvgView
        coords={coords}
        points={points}
        domainMin={domainMin}
        domainMax={domainMax}
        isUp={isUp}
        gradientId={gradientId}
        activePoint={activePoint}
        hoverIndex={hoverIndex}
        isLoading={isLoading}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIndex(null)}
      />
    </div>
  );
}
