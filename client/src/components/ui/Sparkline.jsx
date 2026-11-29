import { useId } from 'react';

export function Sparkline({
  data = [],
  width = 80,
  height = 24,
  strokeWidth = 1.5,
  color,
  className = '',
}) {
  const gradientId = useId();

  if (!Array.isArray(data) || data.length < 2) {
    return <div style={{ width, height }} className={className} />;
  }

  const numericValues = data.map((d) =>
    typeof d === 'number' ? d : Number(d?.close ?? d?.value ?? 0),
  );
  const min = Math.min(...numericValues);
  const max = Math.max(...numericValues);
  const range = max - min || 1;

  // Determine trend color if not explicitly provided
  const isUp = numericValues[numericValues.length - 1] >= numericValues[0];
  const strokeColor = color || (isUp ? 'var(--profit)' : 'var(--loss)');

  // Calculate coordinates with 2px padding
  const padding = 2;
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;

  const points = numericValues.map((val, idx) => {
    const x = padding + (idx / (numericValues.length - 1)) * innerWidth;
    const y = padding + innerHeight - ((val - min) / range) * innerHeight;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${points.join(' L ')}`;
  const areaPath = `${linePath} L ${width - padding},${height} L ${padding},${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.25" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
