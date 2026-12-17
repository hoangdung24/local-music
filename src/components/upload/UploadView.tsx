import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  FileAudio,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { formatBytes, formatDuration } from '../../lib/format.ts';
import { parseAudioFile, type ParsedUploadFile } from '../../lib/metadataParser.ts';
import { AuthRequiredError } from '../../lib/syncEngine.ts';
import { uploadParsedTrack } from '../../lib/uploader.ts';
import { useLibraryStore } from '../../stores/libraryStore.ts';
import { useSyncStore } from '../../stores/syncStore.ts';

interface UploadQueueItem {
  parsed: ParsedUploadFile;
  status: 'ready' | 'uploading' | 'done' | 'duplicate' | 'error';
  progress: number;
  errorMessage?: string;
}

export default function UploadView() {
  const isOnline = useSyncStore((s) => s.isOnline);
  const authStatus = useSyncStore((s) => s.authStatus);
  const checkAuth = useSyncStore((s) => s.checkAuth);
  const unlockUploads = useSyncStore((s) => s.unlockUploads);
  const lockUploads = useSyncStore((s) => s.lockUploads);
  const pushToast = useSyncStore((s) => s.pushToast);
  const openAuthDialog = useSyncStore((s) => s.openAuthDialog);
  const refreshStorageStats = useSyncStore((s) => s.refreshStorageStats);
  const refreshFromLocal = useLibraryStore((s) => s.refreshFromLocal);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadKeyInputRef = useRef<HTMLInputElement>(null);
  const [uploadKeyInput, setUploadKeyInput] = useState('');
  const [uploadKeyError, setUploadKeyError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const [items, setItems] = useState<UploadQueueItem[]>([]);
  const [parsing, setParsing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [keepOffline, setKeepOffline] = useState(true);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    if (isOnline) {
      void checkAuth();
    }
  }, [isOnline, checkAuth]);

  async function handleUnlockSubmit(e: FormEvent) {
    e.preventDefault();
    if (!uploadKeyInput.trim()) {
      setUploadKeyError('Enter your owner upload key.');
      uploadKeyInputRef.current?.focus();
      return;
    }
    setUnlocking(true);
    setUploadKeyError(null);
    try {
      await unlockUploads(uploadKeyInput);
      setUploadKeyInput('');
    } catch (err) {
      setUploadKeyError(err instanceof Error ? err.message : 'Invalid upload key.');
      uploadKeyInputRef.current?.focus();
    } finally {
      setUnlocking(false);
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setParsing(true);
    const added: UploadQueueItem[] = [];
    for (const file of Array.from(fileList)) {
      const parsed = await parseAudioFile(file);
      added.push({ parsed, status: 'ready', progress: 0 });
      // Yield to main thread between files to preserve responsiveness (INP)
      await new Promise((r) => setTimeout(r, 0));
    }
    setItems((prev) => [...prev, ...added]);
    setParsing(false);
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    void handleFiles(e.target.files);
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    void handleFiles(e.dataTransfer.files);
  }

  function updateItemMeta(id: string, patch: Partial<ParsedUploadFile>) {
    setItems((prev) =>
      prev.map((it) => (it.parsed.id === id ? { ...it, parsed: { ...it.parsed, ...patch } } : it)),
    );
  }

  function removeItem(id: string) {
    setItems((prev) => {
      const target = prev.find((it) => it.parsed.id === id);
      if (target?.parsed.coverPreviewUrl) {
        URL.revokeObjectURL(target.parsed.coverPreviewUrl);
      }
      return prev.filter((it) => it.parsed.id !== id);
    });
  }

  async function handleUploadAll() {
    if (!isOnline) {
      pushToast({ kind: 'error', message: 'Connect to the internet before uploading to Cloudflare.' });
      return;
    }
    const pending = items.filter((it) => it.status === 'ready' || it.status === 'error');
    if (pending.length === 0) return;

    setUploading(true);
    let successCount = 0;

    for (const item of pending) {
      const id = item.parsed.id;
      setItems((prev) =>
        prev.map((it) =>
          it.parsed.id === id ? { ...it, status: 'uploading', progress: 5, errorMessage: undefined } : it,
        ),
      );

      try {
        const res = await uploadParsedTrack(item.parsed, {
          keepOffline,
          onProgress: (pct) => {
            setItems((prev) =>
              prev.map((it) => (it.parsed.id === id ? { ...it, progress: pct } : it)),
            );
          },
        });
        successCount++;
        setItems((prev) =>
          prev.map((it) =>
            it.parsed.id === id
              ? { ...it, status: res.duplicate ? 'duplicate' : 'done', progress: 100 }
              : it,
          ),
        );
      } catch (err) {
        if (err instanceof AuthRequiredError) {
          setItems((prev) =>
            prev.map((it) => (it.parsed.id === id ? { ...it, status: 'ready', progress: 0 } : it)),
          );
          setUploading(false);
          openAuthDialog(err.scope);
          return;
        }
        const message = err instanceof Error ? err.message : 'Upload failed.';
        setItems((prev) =>
          prev.map((it) =>
            it.parsed.id === id ? { ...it, status: 'error', errorMessage: message } : it,
          ),
        );
      }
    }

    await refreshFromLocal();
    await refreshStorageStats();
    setUploading(false);
    if (successCount > 0) {
      pushToast({
        kind: 'success',
        message: `Uploaded ${successCount} track${successCount === 1 ? '' : 's'} to Cloudflare R2.`,
      });
    }
  }

  const readyCount = items.filter((it) => it.status === 'ready' || it.status === 'error').length;

  if (!authStatus.uploadConfigured) {
    return (
      <section
        aria-labelledby="upload-disabled-title"
        className="mx-auto max-w-lg rounded-[3px] border border-border bg-card p-6 text-center sm:p-8"
      >
        <span
          aria-hidden="true"
          className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-[3px] bg-destructive/10 text-destructive"
        >
          <ShieldAlert size={26} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h2
          id="upload-disabled-title"
          className="mt-4 text-[1.068rem] font-semibold tracking-[0.04em] text-foreground"
        >
          Uploads Disabled on Server
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Anonymous uploads are blocked. Configure <code className="rounded-[2px] bg-surface-mist px-1.5 py-0.5 text-foreground">UPLOAD_KEY</code>{' '}
          via <code className="rounded-[2px] bg-surface-mist px-1.5 py-0.5 text-foreground">wrangler secret put UPLOAD_KEY</code>{' '}
          (or <code className="rounded-[2px] bg-surface-mist px-1.5 py-0.5 text-foreground">.dev.vars</code> locally) to enable owner uploads.
        </p>
      </section>
    );
  }

  if (!authStatus.uploadAuthorized) {
    return (
      <section
        aria-labelledby="upload-gate-title"
        className="mx-auto max-w-[408px] rounded-[3px] border border-border bg-card p-6 sm:p-8"
      >
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[3px] bg-primary-soft text-on-primary"
          >
            <KeyRound size={22} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div>
            <h2
              id="upload-gate-title"
              className="text-[1.068rem] font-semibold tracking-[0.04em] text-foreground"
            >
              Owner Upload Key Required
            </h2>
            <p className="text-xs text-muted-foreground">
              Anonymous visitors cannot upload tracks to this repository.
            </p>
          </div>
        </div>

        <form onSubmit={handleUnlockSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <label
              htmlFor="owner-upload-key"
              className="block text-xs font-semibold uppercase tracking-[0.06em] text-foreground"
            >
              Owner Upload Key
            </label>
            <input
              ref={uploadKeyInputRef}
              id="owner-upload-key"
              name="uploadKey"
              type="password"
              autoComplete="current-password"
              value={uploadKeyInput}
              onChange={(e) => setUploadKeyInput(e.target.value)}
              disabled={!isOnline}
              aria-invalid={uploadKeyError ? 'true' : undefined}
              aria-describedby={uploadKeyError ? 'owner-upload-key-error' : undefined}
              placeholder="Enter owner upload key…"
              className="mt-1.5 h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow px-3.5 text-base text-foreground placeholder:text-muted-foreground disabled:opacity-50"
            />
            {uploadKeyError && (
              <p id="owner-upload-key-error" role="alert" className="mt-1.5 text-sm text-destructive">
                {uploadKeyError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={!isOnline || unlocking}
            className="cp-transition inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] bg-primary px-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-on-primary hover:bg-primary-hover disabled:opacity-50"
          >
            <KeyRound size={18} strokeWidth={2} aria-hidden="true" />
            <span>{unlocking ? 'Verifying…' : 'Unlock Uploads'}</span>
          </button>
        </form>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[3px] border border-border bg-primary-soft px-4 py-3">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-on-primary">
          <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
          <span>Owner Verified — Uploads Unlocked</span>
        </span>
        <button
          type="button"
          onClick={() => void lockUploads()}
          className="cp-transition inline-flex h-10 items-center gap-1.5 rounded-[3px] border border-secondary bg-background px-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary"
        >
          <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Lock Uploads</span>
        </button>
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`cp-transition rounded-[3px] border-2 border-dashed p-8 text-center ${
          dragActive ? 'border-secondary bg-primary-soft' : 'border-border-strong bg-card'
        }`}
      >
        <input
          ref={fileInputRef}
          id="audio-file-input"
          type="file"
          multiple
          accept=".mp3,.flac,.m4a,.wav,.ogg,.opus,audio/*"
          onChange={handleFileInput}
          className="sr-only"
        />
        <div className="mx-auto flex max-w-md flex-col items-center">
          <span
            aria-hidden="true"
            className="inline-flex h-14 w-14 items-center justify-center rounded-[3px] border border-champagne-border bg-oat text-secondary"
          >
            <Upload size={26} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-[0.04em] text-foreground">
            Upload Music to Cloudflare R2
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Drop MP3, FLAC, M4A, WAV, or OGG files here. Tags and album art are extracted locally
            before upload.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="cp-transition mt-5 inline-flex h-12 items-center gap-2 rounded-[3px] bg-primary px-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-on-primary hover:bg-primary-hover"
          >
            <FileAudio size={18} strokeWidth={2} aria-hidden="true" />
            <span>{parsing ? 'Reading Audio Tags…' : 'Select Audio Files'}</span>
          </button>
        </div>
      </div>

      {items.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[3px] border border-border bg-card p-4">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                checked={keepOffline}
                onChange={(e) => setKeepOffline(e.target.checked)}
                className="h-5 w-5 accent-accent"
              />
              <span>Keep offline copy on this device immediately</span>
            </label>

            <button
              type="button"
              disabled={!isOnline || uploading || readyCount === 0}
              onClick={() => void handleUploadAll()}
              className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] bg-primary px-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-on-primary hover:bg-primary-hover disabled:opacity-40"
            >
              {uploading ? (
                <Loader2 size={18} strokeWidth={2} className="animate-spin" aria-hidden="true" />
              ) : (
                <Upload size={18} strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {uploading ? 'Uploading…' : `Upload ${readyCount} Track${readyCount === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>

          <ul className="space-y-3">
            {items.map(({ parsed, status, progress, errorMessage }) => (
              <li
                key={parsed.id}
                className="space-y-3 rounded-[3px] border border-border bg-card p-4"
              >
                <div className="flex items-start gap-3.5">
                  {parsed.coverPreviewUrl ? (
                    <img
                      src={parsed.coverPreviewUrl}
                      alt=""
                      width={56}
                      height={56}
                      className="h-14 w-14 shrink-0 rounded-none border border-border object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-none border border-border bg-surface-mist text-muted-foreground"
                    >
                      <FileAudio size={22} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                  )}

                  <div className="grid min-w-0 flex-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor={`up-title-${parsed.id}`}
                        className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
                      >
                        Title
                      </label>
                      <input
                        id={`up-title-${parsed.id}`}
                        type="text"
                        value={parsed.title}
                        disabled={status !== 'ready' && status !== 'error'}
                        onChange={(e) => updateItemMeta(parsed.id, { title: e.target.value })}
                        className="mt-0.5 h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow px-3 text-base text-foreground disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`up-artist-${parsed.id}`}
                        className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
                      >
                        Artist
                      </label>
                      <input
                        id={`up-artist-${parsed.id}`}
                        type="text"
                        value={parsed.artist}
                        disabled={status !== 'ready' && status !== 'error'}
                        onChange={(e) => updateItemMeta(parsed.id, { artist: e.target.value })}
                        className="mt-0.5 h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow px-3 text-base text-foreground disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`up-album-${parsed.id}`}
                        className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
                      >
                        Album
                      </label>
                      <input
                        id={`up-album-${parsed.id}`}
                        type="text"
                        value={parsed.album}
                        disabled={status !== 'ready' && status !== 'error'}
                        onChange={(e) => updateItemMeta(parsed.id, { album: e.target.value })}
                        className="mt-0.5 h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow px-3 text-base text-foreground disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={status === 'uploading'}
                    onClick={() => removeItem(parsed.id)}
                    aria-label={`Remove ${parsed.title} from upload list`}
                    className="cp-transition inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[3px] text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-30"
                  >
                    <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    {parsed.fileExt.toUpperCase()} · {formatBytes(parsed.sizeBytes)} ·{' '}
                    {formatDuration(parsed.durationSec)}
                  </span>

                  {status === 'done' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-promo">
                      <CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Uploaded</span>
                    </span>
                  )}
                  {status === 'duplicate' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-promo">
                      <CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Already in Repo (Deduplicated)</span>
                    </span>
                  )}
                  {status === 'uploading' && (
                    <span className="tabular-nums text-foreground">Uploading {progress}%…</span>
                  )}
                  {status === 'error' && (
                    <span role="alert" className="inline-flex items-center gap-1 text-destructive">
                      <XCircle size={14} strokeWidth={2} aria-hidden="true" />
                      <span>{errorMessage}</span>
                    </span>
                  )}
                </div>

                {status === 'uploading' && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-mist">
                    <div
                      className="h-full bg-accent transition-[width] duration-150"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
