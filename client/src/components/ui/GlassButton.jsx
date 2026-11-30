import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const BUTTON_VARIANTS = {
  primary: 'gd-primary',
  secondary: 'gd-secondary',
  buy: 'gd-primary bg-brand text-white border-brand-border',
  sell: 'gd-primary bg-loss text-white border-loss-border',
  danger:
    'gd-secondary border-loss-border bg-loss-surface text-loss-text hover:bg-loss hover:text-white',
  ghost: 'gd-secondary border-transparent bg-transparent',
};

const BUTTON_SIZES = {
  xs: '!min-h-[32px] px-3 py-1 text-[11px]',
  sm: '!min-h-[36px] px-3.5 py-1.5 text-xs',
  md: '',
  lg: '!min-h-[44px] px-5 py-2.5 text-sm',
};

/**
 * Pill-shaped frosted Glassy button supporting primary, secondary, buy, sell, and danger variants.
 */
export const GlassButton = forwardRef(function GlassButton(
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
  const variantClass = BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary;
  const sizeClass = BUTTON_SIZES[size] || '';
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading ? 'true' : undefined}
      className={`${variantClass} ${sizeClass} disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
      ) : LeftIcon ? (
        <LeftIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : null}
      <span>{children}</span>
      {!loading && RightIcon ? (
        <RightIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : null}
    </button>
  );
});
