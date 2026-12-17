import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Lock, X } from 'lucide-react';
import { useSyncStore } from '../../stores/syncStore.ts';

export function AuthDialog() {
  const open = useSyncStore((s) => s.authDialogOpen);
  const mode = useSyncStore((s) => s.authDialogMode);
  const closeAuthDialog = useSyncStore((s) => s.closeAuthDialog);
  const login = useSyncStore((s) => s.login);
  const unlockUploads = useSyncStore((s) => s.unlockUploads);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setError(null);
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!passphrase.trim()) {
      setError(mode === 'upload' ? 'Enter your owner upload key.' : 'Enter your repository passphrase.');
      inputRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'upload') {
        await unlockUploads(passphrase);
      } else {
        await login(passphrase);
      }
      setPassphrase('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
      inputRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="cp-dialog"
      aria-labelledby="auth-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        closeAuthDialog();
      }}
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[3px] bg-primary-soft text-on-primary"
            >
              <Lock size={20} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="auth-dialog-title"
                className="text-[1.068rem] font-semibold tracking-[0.04em] text-foreground"
              >
                {mode === 'upload' ? 'Enter Owner Upload Key' : 'Sign In to Cloudflare Repo'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {mode === 'upload'
                  ? 'Required for uploading, editing, or deleting tracks.'
                  : 'Offline playback works without signing in.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthDialog}
            aria-label="Close sign in dialog"
            className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-[3px] text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <label
              htmlFor="repo-passphrase"
              className="block text-xs font-semibold uppercase tracking-[0.06em] text-foreground"
            >
              {mode === 'upload' ? 'Owner Upload Key' : 'Repository Passphrase'}
            </label>
            <input
              ref={inputRef}
              id="repo-passphrase"
              name="passphrase"
              type="password"
              autoComplete="current-password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={error ? 'repo-passphrase-error' : undefined}
              placeholder={mode === 'upload' ? 'Enter owner upload key…' : 'Enter passphrase…'}
              className="mt-1.5 h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow px-3.5 text-base text-foreground placeholder:text-muted-foreground"
            />
            {error && (
              <p id="repo-passphrase-error" role="alert" className="mt-1.5 text-sm text-destructive">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={closeAuthDialog}
              className="cp-transition inline-flex h-12 items-center justify-center rounded-[3px] border border-secondary bg-background px-5 text-xs font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary-soft"
            >
              Stay Offline
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cp-transition inline-flex h-12 items-center justify-center rounded-[3px] bg-primary px-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {submitting
                ? mode === 'upload'
                  ? 'Verifying…'
                  : 'Signing In…'
                : mode === 'upload'
                  ? 'Unlock'
                  : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
