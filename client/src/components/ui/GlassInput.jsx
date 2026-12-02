import { forwardRef, useId } from 'react';
import { ChevronDown } from 'lucide-react';

function resolveFieldMeta({ id, label, error, helperText, autoId, prefixName }) {
  const controlId = id || (label ? `${prefixName}-${autoId}` : undefined);
  const errorId = controlId ? `${controlId}-error` : undefined;
  const helperId = controlId ? `${controlId}-helper` : undefined;
  const describedBy = error ? errorId : helperText ? helperId : undefined;
  return { controlId, errorId, helperId, describedBy };
}

function FieldLabel({ htmlFor, label, required }) {
  if (!label) return null;
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-semibold text-content-secondary">
      {label}
      {required ? <span className="ml-0.5 text-loss-text">*</span> : null}
    </label>
  );
}

function FieldFeedback({ error, errorRole = 'alert', helperText, errorId, helperId }) {
  if (error) {
    return (
      <p id={errorId} role={errorRole} className="mt-1.5 text-xs text-loss-text">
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

/**
 * Translucent Glassy text/search/form input with accessible label, icon, prefix/suffix, and validation message.
 */
export const GlassInput = forwardRef(function GlassInput(
  {
    label,
    error,
    errorRole = 'alert',
    helperText,
    id,
    prefix,
    suffix,
    icon: Icon,
    className = '',
    fieldClassName = '',
    inputClassName = '',
    type = 'text',
    required,
    ...props
  },
  ref,
) {
  const autoId = useId();
  const meta = resolveFieldMeta({
    id,
    label,
    error,
    helperText,
    autoId,
    prefixName: 'glass-input',
  });

  return (
    <div className={`w-full ${className}`}>
      <FieldLabel htmlFor={meta.controlId} label={label} required={required} />
      <div className={`glass-field w-full ${error ? 'border-loss' : ''} ${fieldClassName}`}>
        {Icon ? (
          <Icon className="h-3.5 w-3.5 shrink-0 text-content-muted" aria-hidden="true" />
        ) : null}
        {prefix ? <span className="shrink-0 text-xs text-content-muted">{prefix}</span> : null}
        <input
          ref={ref}
          id={meta.controlId}
          type={type}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={meta.describedBy}
          className={`min-h-[36px] w-full bg-transparent text-sm text-content-primary focus:outline-none ${inputClassName}`}
          {...props}
        />
        {suffix ? <span className="shrink-0 text-xs text-content-muted">{suffix}</span> : null}
      </div>
      <FieldFeedback
        error={error}
        errorRole={errorRole}
        helperText={helperText}
        errorId={meta.errorId}
        helperId={meta.helperId}
      />
    </div>
  );
});

/**
 * Translucent Glassy dropdown select matching `.gd-filter` styling with accessible label & error feedback.
 */
export const GlassSelect = forwardRef(function GlassSelect(
  {
    label,
    error,
    helperText,
    id,
    icon: Icon,
    options = [],
    className = '',
    fieldClassName = '',
    selectClassName = '',
    children,
    required,
    ...props
  },
  ref,
) {
  const autoId = useId();
  const meta = resolveFieldMeta({
    id,
    label,
    error,
    helperText,
    autoId,
    prefixName: 'glass-select',
  });

  return (
    <div className={`w-full ${className}`}>
      <FieldLabel htmlFor={meta.controlId} label={label} required={required} />
      <div className={`gd-filter relative w-full ${error ? 'border-loss' : ''} ${fieldClassName}`}>
        {Icon ? (
          <Icon className="h-3.5 w-3.5 shrink-0 text-content-muted" aria-hidden="true" />
        ) : null}
        <select
          ref={ref}
          id={meta.controlId}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={meta.describedBy}
          className={`min-h-[36px] w-full appearance-none bg-transparent pr-6 text-sm text-content-primary focus:outline-none ${selectClassName}`}
          {...props}
        >
          {options.length > 0
            ? options.map((opt) => {
                const value = typeof opt === 'string' ? opt : opt.value;
                const optLabel = typeof opt === 'string' ? opt : opt.label;
                return (
                  <option key={value} value={value}>
                    {optLabel}
                  </option>
                );
              })
            : children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-muted"
          aria-hidden="true"
        />
      </div>
      <FieldFeedback
        error={error}
        helperText={helperText}
        errorId={meta.errorId}
        helperId={meta.helperId}
      />
    </div>
  );
});
