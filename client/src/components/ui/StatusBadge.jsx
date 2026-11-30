const TEAL_STATUSES = new Set([
  'COMPLETE',
  'FILLED',
  'RUNNING',
  'ACTIVE',
  'OPEN',
  'BUY',
  'GAIN',
  'VERIFIED',
  'APPROVED',
  'SIMULATED',
  'LIVE',
]);

const CORAL_STATUSES = new Set([
  'CANCELLED',
  'REJECTED',
  'FAILED',
  'EXCEPTIONS',
  'NEEDS REVIEW',
  'SUSPENDED',
  'HALTED',
  'SELL',
  'LOSS',
  'CLOSED',
]);

const OCHRE_STATUSES = new Set(['PENDING', 'PARTIAL', 'SCHEDULED', 'WARNING', 'LIMIT', 'GTC']);

function inferStatusTone(status, children) {
  const raw = String(status ?? (typeof children === 'string' ? children : ''))
    .toUpperCase()
    .trim();
  if (TEAL_STATUSES.has(raw)) return 'teal';
  if (CORAL_STATUSES.has(raw)) return 'coral';
  if (OCHRE_STATUSES.has(raw)) return 'ochre';
  return 'ink';
}

const TONE_MAP = {
  teal: 'teal',
  gain: 'teal',
  coral: 'coral',
  loss: 'coral',
  danger: 'coral',
  ochre: 'ochre',
  warning: 'ochre',
  ink: 'ink',
  neutral: 'ink',
};

/**
 * Pill status badge matching `.gd-status` with automatic domain status tone mapping.
 */
export function StatusBadge({
  status,
  tone,
  variant,
  showDot = true,
  className = '',
  children,
  ...props
}) {
  const explicit = TONE_MAP[tone || variant];
  const resolved = explicit || inferStatusTone(status, children);

  return (
    <span className={`gd-status ${className}`} data-state={resolved} {...props}>
      {showDot ? <i aria-hidden="true" /> : null}
      <span>{children ?? status}</span>
    </span>
  );
}
