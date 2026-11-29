import { Clock } from 'lucide-react';
import { formatTimestamp } from '../../lib/formatters.js';
import { Badge } from './Badge.jsx';

function resolveSourceMeta(normalized) {
  if (normalized === 'LIVE' || normalized === 'REALTIME') {
    return { variant: 'gain', label: 'LIVE', tooltip: 'Real-time market feed' };
  }
  if (normalized.includes('DELAYED')) {
    return {
      variant: 'warning',
      label: 'LIVE-DELAYED',
      tooltip: 'Delayed third-party market quotes',
    };
  }
  if (normalized === 'STALE') {
    return { variant: 'loss', label: 'STALE', tooltip: 'Market quote may be outdated' };
  }
  return {
    variant: 'purple',
    label: 'SIMULATED',
    tooltip: 'Simulated market quotes for paper trading',
  };
}

export function DataSourceBadge({
  source = 'SIMULATED',
  asOf,
  isStale = false,
  compact = false,
  showTimestamp = true,
  className = '',
}) {
  const normalized = isStale ? 'STALE' : String(source || 'SIMULATED').toUpperCase();
  const { variant, label, tooltip } = resolveSourceMeta(normalized);
  const formattedAsOf = asOf ? formatTimestamp(asOf) : '';
  const validTimestamp = Boolean(formattedAsOf && formattedAsOf !== '—');
  const hasTimestamp = showTimestamp && !compact && validTimestamp;
  const titleText = validTimestamp ? `${tooltip} • As of ${formattedAsOf}` : tooltip;

  return (
    <span title={titleText} className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <Badge variant={variant} size="xs" dot>
        {label}
      </Badge>
      {hasTimestamp ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-content-muted tabular-nums">
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>As of {formattedAsOf}</span>
        </span>
      ) : null}
    </span>
  );
}
