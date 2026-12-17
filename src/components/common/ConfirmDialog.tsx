import { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = true,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      cancelBtnRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="cp-dialog"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <div className="p-6 space-y-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] ${
              destructive ? 'bg-destructive/10 text-destructive' : 'bg-primary-soft text-on-primary'
            }`}
          >
            <AlertTriangle size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="confirm-dialog-title"
              className="text-[1.068rem] font-semibold tracking-[0.04em] text-foreground"
            >
              {title}
            </h2>
            <p id="confirm-dialog-desc" className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="cp-transition inline-flex h-12 items-center justify-center rounded-[3px] border border-secondary bg-background px-5 text-xs font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary-soft"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`cp-transition inline-flex h-12 items-center justify-center rounded-[3px] px-5 text-xs font-semibold uppercase tracking-[0.08em] ${
              destructive
                ? 'bg-destructive text-on-destructive hover:opacity-90'
                : 'bg-primary text-on-primary hover:bg-primary-hover'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
