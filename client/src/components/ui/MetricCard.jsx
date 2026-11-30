import { ArrowDownRight, ArrowUpRight, HelpCircle } from 'lucide-react';
import { PriceChange } from './PriceChange.jsx';
import { Tooltip } from './Tooltip.jsx';

function MetricHeaderAction({ badge, icon: Icon }) {
  if (badge) return badge;
  if (!Icon) return null;
  return (
    <span className="gd-metric-icon" aria-hidden="true">
      <Icon />
    </span>
  );
}

function MetricCaptionRow({ delta, change, changePercent, tone, caption }) {
  const isNegative = typeof delta === 'string' && (delta.startsWith('-') || delta.startsWith('−'));
  const hasPriceDelta = change !== undefined || changePercent !== undefined;

  return (
    <div className="gd-metric-caption">
      {delta ? (
        <span className="gd-delta" data-attention={tone === 'coral' || isNegative}>
          {isNegative ? (
            <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
          ) : (
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          )}
          {delta}
        </span>
      ) : hasPriceDelta ? (
        <PriceChange value={change} percent={changePercent} size="sm" />
      ) : null}
      {caption ? <span>{caption}</span> : null}
    </div>
  );
}

/**
 * Spatial metric KPI card supporting featured dark-teal styling, delta badges, and helper tooltips.
 */
export function MetricCard({
  title,
  label,
  value,
  icon,
  badge,
  subtext,
  detail,
  helpText,
  delta,
  change,
  changePercent,
  tone,
  footer,
  className = '',
}) {
  const heading = title ?? label;
  const caption = detail ?? subtext;

  return (
    <article className={`gd-metric ${className}`} data-tone={tone === 'teal' ? 'teal' : undefined}>
      <div className="gd-metric-head">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{heading}</span>
          {helpText ? (
            <Tooltip content={helpText}>
              <button
                type="button"
                aria-label={`About ${heading}`}
                className="rounded text-content-muted hover:text-content-primary focus-visible:outline-none"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
          ) : null}
        </span>
        <MetricHeaderAction badge={badge} icon={icon} />
      </div>

      <strong className="gd-metric-value tabular-nums">{value}</strong>

      <MetricCaptionRow
        delta={delta}
        change={change}
        changePercent={changePercent}
        tone={tone}
        caption={caption}
      />

      {footer ? <div className="mt-3 border-t border-border-subtle pt-2.5">{footer}</div> : null}
    </article>
  );
}
