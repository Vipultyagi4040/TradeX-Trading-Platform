/**
 * Consistent editorial Glassy view header matching `.gd-view-head` hierarchy and action bar.
 */
export function PageHeader({
  title,
  subtitle,
  description,
  badge,
  actions,
  className = '',
  ...props
}) {
  const copy = subtitle ?? description;

  return (
    <header className={`gd-view-head ${className}`} {...props}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1>{title}</h1>
          {badge}
        </div>
        {copy ? <p>{copy}</p> : null}
      </div>
      {actions ? <div className="gd-view-actions">{actions}</div> : null}
    </header>
  );
}
