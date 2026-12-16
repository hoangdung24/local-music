import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Lock, X } from 'lucide-react';
import { useSyncStore } from '../../stores/syncStore.ts';

export function AuthDialog() {
  const open = useSyncStore((s) => s.authDialogOpen);
  const closeAuthDialog = useSyncStore((s) => s.closeAuthDialog);
  const login = useSyncStore((s) => s.login);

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
      setError('Enter your repository passphrase.');
      inputRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await login(passphrase);
      setPassphrase('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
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
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-secondary/25 text-foreground"
            >
              <Lock size={20} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <h2 id="auth-dialog-title" className="text-lg font-semibold text-foreground">
                Sign In to Cloudflare Repo
              </h2>
              <p className="text-xs text-muted-foreground">
                Offline playback works without signing in.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthDialog}
            aria-label="Close sign in dialog"
            className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <label htmlFor="repo-passphrase" className="block text-sm font-medium text-foreground">
              Repository Passphrase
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
              placeholder="Enter passphrase…"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-muted px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground"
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
              className="cp-transition min-h-[44px] rounded-xl border border-border bg-muted px-4 py-2 text-sm font-medium text-foreground hover:bg-primary"
            >
              Stay Offline
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cp-transition min-h-[44px] rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-on-accent hover:opacity-90 disabled:opacity-60"
            >
              {submitting ? 'Signing In…' : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
