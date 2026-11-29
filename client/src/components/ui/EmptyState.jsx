import { Inbox } from 'lucide-react';
import { Button } from './Button.jsx';

export function EmptyState({
  icon: Icon = Inbox,
  title = 'No data available',
  description = 'There are no items to display at this time.',
  actionLabel,
  onAction,
  className = '',
}) {
  return (
    <div
      className={`liquid-glass flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-xl border border-dashed border-border-strong ${className}`}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-app-subtle text-content-muted mb-3 border border-border-subtle">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-content-primary">{title}</h3>
      <p className="mt-1 text-xs text-content-secondary max-w-sm">{description}</p>
      {actionLabel && onAction ? (
        <div className="mt-4">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
