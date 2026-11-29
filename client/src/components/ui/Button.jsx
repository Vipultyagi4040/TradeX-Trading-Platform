import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'royal-btn-primary glass-sheen bg-brand text-white focus-visible:ring-brand border border-brand-border',
  secondary: 'royal-btn-secondary text-content-primary focus-visible:ring-brand',
  ghost:
    'bg-transparent text-content-secondary hover:text-content-primary hover:bg-[var(--glass-bg-hover)] rounded-full border border-transparent focus-visible:ring-brand',
  buy: 'royal-btn-primary glass-sheen bg-brand text-white focus-visible:ring-brand border border-brand-border',
  sell: 'royal-btn-danger-pill glass-sheen bg-loss text-white hover:opacity-95 focus-visible:ring-loss border border-loss-border',
  danger:
    'royal-btn-danger-pill bg-loss-surface text-loss-text hover:bg-loss hover:text-white border border-loss-border focus-visible:ring-loss',
  outline: 'royal-btn-secondary text-content-primary focus-visible:ring-brand',
};

const SIZES = {
  xs: 'px-2.5 py-1 text-xs gap-1 rounded-full',
  sm: 'px-3 py-1.5 text-xs font-medium gap-1.5 rounded-full',
  md: 'px-4 py-2 text-sm font-medium gap-2 rounded-full',
  lg: 'px-6 py-2.5 text-base font-semibold gap-2.5 rounded-full',
};

export const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    leftIcon: LeftIcon,
    rightIcon: RightIcon,
    className = '',
    type = 'button',
    ...props
  },
  ref,
) {
  const variantClass = VARIANTS[variant] || VARIANTS.primary;
  const sizeClass = SIZES[size] || SIZES.md;
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading ? 'true' : undefined}
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg disabled:cursor-not-allowed disabled:opacity-50 select-none ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : LeftIcon ? (
        <LeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : null}
      <span>{children}</span>
      {!loading && RightIcon ? <RightIcon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
    </button>
  );
});
