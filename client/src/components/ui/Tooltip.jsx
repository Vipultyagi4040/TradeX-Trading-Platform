import { useId, useState } from 'react';

const POSITION_CLASSES = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

export function Tooltip({ content, position = 'top', children, className = '' }) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  if (!content) return children;

  const posClass = POSITION_CLASSES[position] || POSITION_CLASSES.top;

  return (
    <span
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span aria-describedby={open ? tooltipId : undefined} className="inline-flex items-center">
        {children}
      </span>
      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          className={`liquid-glass-hero pointer-events-none absolute z-50 w-max max-w-xs rounded-lg border px-2.5 py-1.5 text-[11px] font-medium text-content-primary shadow-xl ${posClass}`}
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
