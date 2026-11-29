import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export function SkeletonRows({ rows = 4, label = 'Loading content' }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 animate-pulse">
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="h-10 w-full rounded-xl border border-border-subtle bg-app-subtle"
        />
      ))}
    </div>
  );
}

export function EmptyState({ title = 'No data found', description, action }) {
  return (
    <div className="liquid-glass flex flex-col items-center justify-center rounded-card border border-dashed border-border-strong px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full liquid-glass-subtle text-brand">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 font-display text-sm font-bold text-content-primary">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-md text-xs text-content-secondary leading-relaxed">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Failed to load data',
  message = 'A server or network error occurred.',
  onRetry,
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-card border border-loss-border bg-loss-surface backdrop-blur-md px-6 py-8 text-center"
    >
      <AlertCircle className="h-7 w-7 text-loss" aria-hidden="true" />
      <h3 className="mt-2 font-display text-sm font-bold text-content-primary">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-content-secondary">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="royal-btn-secondary mt-4 inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-loss-text shadow-sm"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
