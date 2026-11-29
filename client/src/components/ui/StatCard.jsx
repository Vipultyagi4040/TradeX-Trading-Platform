import { HelpCircle } from 'lucide-react';
import { Card } from './Card.jsx';
import { PriceChange } from './PriceChange.jsx';
import { Tooltip } from './Tooltip.jsx';

export function StatCard({
  label,
  value,
  subtext,
  helpText,
  change,
  changePercent,
  icon: Icon,
  badge,
  footer,
  variant = 'default',
  className = '',
}) {
  const hasDelta = change !== undefined || changePercent !== undefined;

  return (
    <Card variant={variant} className={`p-4 sm:p-5 ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <p className="truncate text-xs font-medium text-content-secondary">{label}</p>
          {helpText ? (
            <Tooltip content={helpText}>
              <button
                type="button"
                aria-label={`About ${label}`}
                className="rounded text-content-muted hover:text-content-primary focus:outline-none focus-visible:ring-1 focus-visible:ring-brand"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
          ) : null}
        </div>
        {badge ? (
          badge
        ) : Icon ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg liquid-glass-subtle text-brand">
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        ) : null}
      </div>

      <p className="mt-2 font-display text-glow-violet text-2xl sm:text-3xl font-bold tracking-tight text-content-primary tabular-nums">
        {value}
      </p>

      {hasDelta ? (
        <div className="mt-1.5">
          <PriceChange value={change} percent={changePercent} size="sm" />
        </div>
      ) : null}

      {subtext ? <p className="mt-1 text-xs text-content-muted leading-snug">{subtext}</p> : null}
      {footer ? <div className="mt-3 pt-3 border-t border-border-subtle">{footer}</div> : null}
    </Card>
  );
}
