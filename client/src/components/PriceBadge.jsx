import { DataSourceBadge } from './ui/DataSourceBadge.jsx';

export function PriceBadge({
  source = 'SIMULATED',
  asOf,
  isStale = false,
  compact = false,
  className = '',
}) {
  return (
    <DataSourceBadge
      source={source}
      asOf={asOf}
      isStale={isStale}
      compact={compact}
      showTimestamp={!compact}
      className={className}
    />
  );
}
