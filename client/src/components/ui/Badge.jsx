const VARIANTS = {
  neutral: 'liquid-pill text-content-secondary',
  gain: 'bg-gain-surface text-gain-text border-gain-border',
  loss: 'bg-loss-surface text-loss-text border-loss-border',
  brand: 'bg-brand-surface text-brand border-brand-border',
  warning: 'bg-warn-surface text-warn-text border-warn-border',
  purple: 'bg-sim-surface text-sim-text border-sim-border',
};

const DOT_COLORS = {
  gain: 'bg-gain',
  loss: 'bg-loss',
  brand: 'bg-brand',
  warning: 'bg-warn',
  purple: 'bg-sim-text',
  neutral: 'bg-content-muted',
};

const SIZES = {
  xs: 'px-1.5 py-0.5 text-[10px]',
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-xs',
};

export function Badge({
  children,
  variant = 'neutral',
  size = 'sm',
  className = '',
  dot = false,
  ...props
}) {
  const variantClass = VARIANTS[variant] || VARIANTS.neutral;
  const sizeClass = SIZES[size] || SIZES.sm;
  const dotClass = DOT_COLORS[variant] || DOT_COLORS.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium uppercase tracking-wider select-none ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {dot ? <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  );
}
