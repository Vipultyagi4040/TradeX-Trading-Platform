const CARD_VARIANTS = {
  default: 'liquid-glass',
  hero: 'liquid-glass-hero',
  subtle: 'liquid-glass-subtle',
};

export function Card({
  children,
  variant = 'default',
  interactive = false,
  className = '',
  ...props
}) {
  const surfaceClass = CARD_VARIANTS[variant] || CARD_VARIANTS.default;
  const hoverClass = interactive ? 'liquid-glass-interactive' : '';

  return (
    <div
      className={`rounded-card text-content-primary ${surfaceClass} ${hoverClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '', ...props }) {
  return (
    <div
      className={`flex flex-col space-y-1.5 border-b border-border-subtle p-4 sm:p-5 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({ children, className = '', as: Component = 'h3', ...props }) {
  return (
    <Component
      className={`font-display text-base font-bold leading-none tracking-tight text-content-primary ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}

export function CardDescription({ children, className = '', ...props }) {
  return (
    <p className={`text-xs text-content-secondary ${className}`} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ children, className = '', ...props }) {
  return (
    <div className={`p-4 sm:p-5 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className = '', ...props }) {
  return (
    <div
      className={`flex items-center border-t border-border-subtle p-4 sm:p-5 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
