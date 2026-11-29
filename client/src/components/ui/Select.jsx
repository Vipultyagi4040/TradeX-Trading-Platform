import { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';

export const Select = forwardRef(function Select(
  {
    label,
    error,
    helperText,
    id,
    options = [],
    className = '',
    selectClassName = '',
    children,
    required,
    ...props
  },
  ref,
) {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  const errorId = selectId ? `${selectId}-error` : undefined;

  return (
    <div className={`w-full ${className}`}>
      {label ? (
        <label
          htmlFor={selectId}
          className="mb-1.5 block text-xs font-medium text-content-secondary"
        >
          {label}
          {required ? <span className="text-loss-text ml-0.5">*</span> : null}
        </label>
      ) : null}

      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`liquid-glass-subtle w-full appearance-none rounded-control px-3 py-2 pr-9 text-sm text-content-primary transition-colors focus:outline-none focus:ring-2 ${
            error
              ? 'border-loss focus:border-loss focus:ring-loss'
              : 'hover:border-brand-border focus:border-brand focus:ring-brand'
          } ${selectClassName}`}
          {...props}
        >
          {options.length > 0
            ? options.map((opt) => (
                <option
                  key={typeof opt === 'string' ? opt : opt.value}
                  value={typeof opt === 'string' ? opt : opt.value}
                  className="bg-app-surface text-content-primary"
                >
                  {typeof opt === 'string' ? opt : opt.label}
                </option>
              ))
            : children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
          aria-hidden="true"
        />
      </div>

      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-loss-text">
          {error}
        </p>
      ) : helperText ? (
        <p className="mt-1.5 text-xs text-content-muted">{helperText}</p>
      ) : null}
    </div>
  );
});
