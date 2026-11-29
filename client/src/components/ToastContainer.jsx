import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { dismissToast } from '../features/ui/toastSlice.js';

const TOAST_STYLES = {
  success: 'border-gain-border text-content-primary',
  error: 'border-loss-border text-content-primary',
  warning: 'border-warn-border text-content-primary',
  info: 'border-brand-border text-content-primary',
};

const ICON_COLORS = {
  success: 'text-gain-text',
  error: 'text-loss-text',
  warning: 'text-warn-text',
  info: 'text-brand',
};

export function ToastContainer() {
  const dispatch = useDispatch();
  const toasts = useSelector((state) => state.toast.items);

  useEffect(() => {
    if (toasts.length === 0) return undefined;
    const latest = toasts[toasts.length - 1];
    const timer = setTimeout(() => {
      dispatch(dismissToast(latest.id));
    }, 4500);
    return () => clearTimeout(timer);
  }, [toasts, dispatch]);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'error'
              ? XCircle
              : toast.type === 'warning'
                ? AlertTriangle
                : Info;
        const iconColor = ICON_COLORS[toast.type] || ICON_COLORS.info;

        return (
          <div
            key={toast.id}
            role="status"
            className={`liquid-glass-hero flex items-start gap-3 rounded-card border p-3.5 shadow-xl ${TOAST_STYLES[toast.type] || TOAST_STYLES.info}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              {toast.title ? (
                <p className="text-xs font-semibold text-content-primary">{toast.title}</p>
              ) : null}
              <p className="text-xs text-content-secondary">{toast.message}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dispatch(dismissToast(toast.id))}
              className="rounded-lg p-1 text-content-muted hover:bg-app-subtle hover:text-content-primary transition-colors"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
