import { forwardRef } from 'react';

function getInputClassNames(prefix, suffix, error, inputClassName) {
  const pl = prefix ? 'pl-9' : 'pl-3';
  const pr = suffix ? 'pr-9' : 'pr-3';
  const borderClass = error
    ? 'border-loss focus:border-loss focus:ring-loss'
    : 'hover:border-brand-border focus:border-brand focus:ring-brand';
  return `liquid-glass-subtle w-full rounded-control text-content-primary placeholder:text-content-muted transition-colors focus:outline-none focus:ring-2 ${pl} ${pr} py-2 text-sm ${borderClass} ${inputClassName}`;
}

function InputLabel({ htmlFor, label, required }) {
  if (!label) return null;
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-content-secondary">
      {label}
      {required ? <span className="text-loss-text ml-0.5">*</span> : null}
    </label>
  );
}

function InputFeedback({ error, helperText, errorId, helperId }) {
  if (error) {
    return (
      <p id={errorId} role="alert" className="mt-1.5 text-xs text-loss-text">
        {error}
      </p>
    );
  }
  if (helperText) {
    return (
      <p id={helperId} className="mt-1.5 text-xs text-content-muted">
        {helperText}
      </p>
    );
  }
  return null;
}

function resolveDescribedBy(error, helperText, errorId, helperId) {
  if (error) return errorId;
  if (helperText) return helperId;
  return undefined;
}

export const Input = forwardRef(function Input(
  {
    label,
    error,
    helperText,
    id,
    prefix,
    suffix,
    className = '',
    inputClassName = '',
    type = 'text',
    required,
    ...props
  },
  ref,
) {
  const fallbackId = label ? label.toLowerCase().replace(/\s+/g, '-') : undefined;
  const inputId = id || fallbackId;
  const errorId = inputId ? `${inputId}-error` : undefined;
  const helperId = inputId ? `${inputId}-helper` : undefined;
  const classes = getInputClassNames(prefix, suffix, error, inputClassName);
  const describedBy = resolveDescribedBy(error, helperText, errorId, helperId);

  return (
    <div className={`w-full ${className}`}>
      <InputLabel htmlFor={inputId} label={label} required={required} />

      <div className="relative flex items-center">
        {prefix ? (
          <div className="pointer-events-none absolute left-3 flex items-center text-content-muted">
            {prefix}
          </div>
        ) : null}

        <input
          ref={ref}
          id={inputId}
          type={type}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={classes}
          {...props}
        />

        {suffix ? (
          <div className="pointer-events-none absolute right-3 flex items-center text-content-muted">
            {suffix}
          </div>
        ) : null}
      </div>

      <InputFeedback error={error} helperText={helperText} errorId={errorId} helperId={helperId} />
    </div>
  );
});
