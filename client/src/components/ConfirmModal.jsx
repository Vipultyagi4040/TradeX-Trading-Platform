import { Button } from './ui/Button.jsx';
import { Modal } from './ui/Modal.jsx';

/**
 * Accessible confirmation dialog backed by Modal (Esc-to-close, focus trap, and focus restore).
 */
export function ConfirmModal({
  isOpen,
  title,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'primary',
  isBusy = false,
  onConfirm,
  onCancel,
  children,
}) {
  const buttonVariant = confirmVariant === 'danger' ? 'sell' : 'buy';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title={title}
      maxWidth="max-w-md"
      preventClose={isBusy}
    >
      <div className="text-sm text-content-secondary">{children}</div>
      <div className="mt-6 flex justify-end gap-3">
        <Button type="button" variant="secondary" disabled={isBusy} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={buttonVariant}
          loading={isBusy}
          disabled={isBusy}
          onClick={onConfirm}
        >
          {isBusy ? 'Processing...' : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
