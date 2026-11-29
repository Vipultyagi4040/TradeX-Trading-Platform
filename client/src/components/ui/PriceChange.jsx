import { useEffect, useRef, useState } from 'react';
import { Minus } from 'lucide-react';
import { formatPercent, formatSignedMoney } from '../../lib/formatters.js';

function useLiveChangeFlash(numericKey, status) {
  const prevRef = useRef(numericKey);
  const [flashClass, setFlashClass] = useState('');

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = numericKey;
    if (prev === numericKey || !status.available) return undefined;
    const isReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)')?.matches;
    if (isReduced) return undefined;

    const cls = status.isPositive ? 'flash-gain' : status.isNegative ? 'flash-loss' : '';
    if (!cls) return undefined;
    setFlashClass(cls);
    const timer = setTimeout(() => setFlashClass(''), 650);
    return () => clearTimeout(timer);
  }, [numericKey, status.available, status.isPositive, status.isNegative]);

  return flashClass;
}

function classifyDelta(rawValue, rawPercent) {
  const numValue = Number(rawValue);
  const numPercent = Number(rawPercent);
  const hasValidVal =
    rawValue !== null && rawValue !== undefined && rawValue !== '' && !Number.isNaN(numValue);
  const hasValidPct =
    rawPercent !== null &&
    rawPercent !== undefined &&
    rawPercent !== '' &&
    !Number.isNaN(numPercent);

  if (!hasValidVal && !hasValidPct) {
    return {
      available: false,
      isPositive: false,
      isNegative: false,
      colorClass: 'text-content-muted',
    };
  }

  const probe = hasValidVal && numValue !== 0 ? numValue : hasValidPct ? numPercent : 0;
  const isPositive = probe > 0;
  const isNegative = probe < 0;
  const colorClass = isPositive
    ? 'text-gain-text'
    : isNegative
      ? 'text-loss-text'
      : 'text-content-muted';

  return {
    available: true,
    hasValidVal,
    hasValidPct,
    isPositive,
    isNegative,
    colorClass,
  };
}

function getSizeClasses(size) {
  if (size === 'xs') return { icon: 'h-3 w-3', text: 'text-[11px] font-medium' };
  if (size === 'lg') return { icon: 'h-4 w-4', text: 'text-sm font-semibold' };
  if (size === 'md') return { icon: 'h-3.5 w-3.5', text: 'text-xs font-semibold' };
  return { icon: 'h-3.5 w-3.5', text: 'text-xs font-medium' };
}

function formatDeltaText({
  status,
  effectiveValue,
  effectivePercent,
  shouldShowValue,
  showPercent,
}) {
  const moneyText =
    shouldShowValue && status.hasValidVal ? formatSignedMoney(String(effectiveValue)) : '';
  const pctText =
    showPercent && status.hasValidPct ? formatPercent(Number(effectivePercent).toFixed(2)) : '';
  const textParts = [];
  if (moneyText) textParts.push(moneyText);
  if (pctText) textParts.push(moneyText ? `(${pctText})` : pctText);
  return textParts.join(' ') || '$0.00';
}

function DeltaArrow({ showIcon, status, iconSize }) {
  if (!showIcon) return null;
  if (status.isPositive) {
    return (
      <span className="text-[0.8em] leading-none shrink-0 text-gain" aria-hidden="true">
        ▲
      </span>
    );
  }
  if (status.isNegative) {
    return (
      <span className="text-[0.8em] leading-none shrink-0 text-loss" aria-hidden="true">
        ▼
      </span>
    );
  }
  return <Minus className={`${iconSize} shrink-0`} aria-hidden="true" />;
}

function resolveDirectionWord(status) {
  if (status.isPositive) return 'Up';
  if (status.isNegative) return 'Down';
  return 'Unchanged';
}

export function PriceChange({
  value,
  percent,
  change,
  changePercent,
  showValue = true,
  showMoney,
  showPercent = true,
  showIcon = true,
  className = '',
  size = 'sm',
}) {
  const effectiveValue = value ?? change;
  const effectivePercent = percent ?? changePercent;
  const shouldShowValue = showMoney ?? showValue;

  const status = classifyDelta(effectiveValue, effectivePercent);
  const { icon: iconSize, text: textSize } = getSizeClasses(size);
  const flashKey = `${effectiveValue ?? ''}:${effectivePercent ?? ''}`;
  const flashClass = useLiveChangeFlash(flashKey, status);

  if (!status.available) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-content-muted tabular-nums ${textSize} ${className}`}
        title="Unavailable"
        aria-label="Price change unavailable"
      >
        <Minus className={`${iconSize} shrink-0`} aria-hidden="true" />
        <span>—</span>
      </span>
    );
  }

  const displayText = formatDeltaText({
    status,
    effectiveValue,
    effectivePercent,
    shouldShowValue,
    showPercent,
  });

  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1 -mx-1 tabular-nums ${status.colorClass} ${textSize} ${flashClass} ${className}`}
      aria-label={`${resolveDirectionWord(status)} ${displayText}`}
    >
      <DeltaArrow showIcon={showIcon} status={status} iconSize={iconSize} />
      <span>{displayText}</span>
    </span>
  );
}
