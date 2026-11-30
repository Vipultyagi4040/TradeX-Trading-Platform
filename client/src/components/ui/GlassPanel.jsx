const PANEL_VARIANTS = {
  default: 'gd-panel',
  subtle: 'gd-panel gd-panel-subtle',
  hero: 'gd-panel liquid-glass-hero',
  stage: 'gd-stage',
};

/**
 * Reusable frosted glass container card matching the Glassy workspace design tokens.
 */
export function GlassPanel({
  title,
  subtitle,
  action,
  variant = 'default',
  interactive = false,
  className = '',
  children,
  ...props
}) {
  const variantClass = PANEL_VARIANTS[variant] || PANEL_VARIANTS.default;
  const hoverClass = interactive ? 'liquid-glass-interactive' : '';

  return (
    <section className={`${variantClass} ${hoverClass} ${className}`} {...props}>
      {title || subtitle || action ? (
        <header className="gd-panel-head">
          <div>
            {title ? <h2>{title}</h2> : null}
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  );
}
