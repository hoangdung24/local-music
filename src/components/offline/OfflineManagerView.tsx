import { useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  HardDrive,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatBytes, formatCount, formatSyncDate, isIosSafari } from '../../lib/format.ts';
import { computeSyncPercent } from '../../lib/syncEngine.ts';
import { useLibraryStore } from '../../stores/libraryStore.ts';
import { useSyncStore } from '../../stores/syncStore.ts';
import { ConfirmDialog } from '../common/ConfirmDialog.tsx';

export default function OfflineManagerView() {
  const tracks = useLibraryStore((s) => s.tracks);
  const isOnline = useSyncStore((s) => s.isOnline);
  const isSyncing = useSyncStore((s) => s.isSyncing);
  const syncProgress = useSyncStore((s) => s.syncProgress);
  const pendingUpdatesCount = useSyncStore((s) => s.pendingUpdatesCount);
  const pendingUpdatesBytes = useSyncStore((s) => s.pendingUpdatesBytes);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const storageStats = useSyncStore((s) => s.storageStats);
  const authStatus = useSyncStore((s) => s.authStatus);

  const syncAll = useSyncStore((s) => s.syncAll);
  const cancelSync = useSyncStore((s) => s.cancelSync);
  const evictTrackIds = useSyncStore((s) => s.evictTrackIds);
  const clearAllOffline = useSyncStore((s) => s.clearAllOffline);
  const openAuthDialog = useSyncStore((s) => s.openAuthDialog);
  const logout = useSyncStore((s) => s.logout);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const syncedTracks = tracks.filter((t) => t.offlineStatus === 'synced');
  const totalRepoBytes = tracks.reduce((sum, t) => sum + t.sizeBytes, 0);
  const quotaPct =
    storageStats.quotaBytes && storageStats.usageBytes
      ? Math.min(100, Math.round((storageStats.usageBytes / storageStats.quotaBytes) * 100))
      : 0;

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  const progressPct = syncProgress ? computeSyncPercent(syncProgress) : 0;

  return (
    <div className="space-y-6">
      {/* Primary Sync Card */}
      <section aria-labelledby="sync-section-title" className="rounded-[3px] border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="sync-section-title"
              className="text-[1.068rem] font-semibold tracking-[0.04em] text-foreground"
            >
              Cloudflare Repository Sync
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Last synced: <span className="text-foreground">{formatSyncDate(lastSyncedAt)}</span> ·{' '}
              {formatCount(syncedTracks.length, 'track')} of {formatCount(tracks.length, 'track')} saved locally
            </p>
            {pendingUpdatesCount > 0 && isOnline && !isSyncing && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-promo">
                <CloudDownload size={14} strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">
                  {pendingUpdatesCount} pending update{pendingUpdatesCount === 1 ? '' : 's'} (
                  {formatBytes(pendingUpdatesBytes)})
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isSyncing ? (
              <button
                type="button"
                onClick={cancelSync}
                className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] border border-destructive bg-background px-5 text-xs font-semibold uppercase tracking-[0.08em] text-destructive hover:bg-destructive/10"
              >
                <XCircle size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>Cancel Sync</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => void syncAll('all')}
                  className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] bg-primary px-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-on-primary hover:bg-primary-hover disabled:opacity-40"
                >
                  <CloudDownload size={18} strokeWidth={2} aria-hidden="true" />
                  <span>Sync Entire Repo</span>
                </button>
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => void syncAll('metadata-only')}
                  className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] border border-secondary bg-background px-5 text-xs font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary-soft disabled:opacity-40"
                >
                  <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Sync Metadata Only</span>
                </button>
              </>
            )}
          </div>
        </div>

        {isSyncing && syncProgress && (
          <div className="mt-5 space-y-2.5 overflow-hidden rounded-[3px] border border-secondary/60 bg-background p-4">
            <div className="flex flex-col gap-1.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <span className="flex min-w-0 flex-1 items-center gap-2 font-medium text-foreground">
                <Loader2 size={15} strokeWidth={2} className="shrink-0 animate-spin text-secondary" aria-hidden="true" />
                <span className="min-w-0 truncate">
                  {syncProgress.currentTrackTitle
                    ? `Downloading "${syncProgress.currentTrackTitle}"…`
                    : syncProgress.phase === 'covers'
                      ? 'Downloading album artwork…'
                      : 'Checking Cloudflare manifest…'}
                </span>
              </span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {syncProgress.completedCount}/{syncProgress.totalCount} ·{' '}
                {formatBytes(syncProgress.bytesDownloaded)} / {formatBytes(syncProgress.totalBytes)}
                {syncProgress.totalBytes > 0 ? ` (${progressPct}%)` : ''}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Sync progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
              className="h-2 w-full overflow-hidden rounded-full bg-surface-mist"
            >
              <div
                className="h-full bg-accent transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Storage Usage Card */}
      <section aria-labelledby="storage-section-title" className="space-y-4 rounded-[3px] border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[3px] border border-champagne-border bg-oat text-secondary"
            >
              <HardDrive size={20} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="storage-section-title"
                className="text-base font-semibold tracking-[0.04em] text-foreground"
              >
                Device Storage
              </h2>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatBytes(storageStats.cachedAudioBytes)} offline audio cached ·{' '}
                {formatBytes(totalRepoBytes)} total remote library
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-[0.04em] ${
                storageStats.persisted
                  ? 'border-secondary bg-primary-soft text-on-primary'
                  : 'border-champagne-border bg-champagne text-foreground'
              }`}
            >
              <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{storageStats.persisted ? 'Persistent Storage Granted' : 'Best-Effort Storage'}</span>
            </span>
          </div>
        </div>

        {storageStats.quotaBytes && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
              <span>Browser origin usage: {formatBytes(storageStats.usageBytes ?? 0)}</span>
              <span>Quota: {formatBytes(storageStats.quotaBytes)} ({quotaPct}%)</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-mist">
              <div className="h-full bg-secondary" style={{ width: `${quotaPct}%` }} />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {authStatus.authRequired && (
              authStatus.authenticated ? (
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="cp-transition h-11 rounded-[3px] border border-secondary bg-background px-4 text-xs font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary-soft"
                >
                  Sign Out of Repo
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthDialog('read')}
                  className="cp-transition h-11 rounded-[3px] bg-primary px-5 text-xs font-semibold uppercase tracking-[0.08em] text-on-primary hover:bg-primary-hover"
                >
                  Sign In to Sync
                </button>
              )
            )}
          </div>

          <button
            type="button"
            disabled={syncedTracks.length === 0}
            onClick={() => setConfirmClearOpen(true)}
            className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] border border-destructive bg-background px-4 text-xs font-semibold uppercase tracking-[0.08em] text-destructive hover:bg-destructive/10 disabled:opacity-40"
          >
            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Clear All Offline Audio</span>
          </button>
        </div>
      </section>

      {/* iOS Add to Home Screen Tip */}
      {isIosSafari() && !isStandalone && (
        <aside className="flex items-start gap-3 rounded-[3px] border border-border bg-primary-soft p-4 text-sm text-foreground">
          <Info size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-secondary" aria-hidden="true" />
          <p className="text-xs leading-relaxed text-on-primary">
            <strong className="font-semibold">iOS Tip:</strong> Tap Share then{' '}
            <strong className="font-semibold">Add to Home Screen</strong> to install
            CloudPulse Music as a standalone app with protected offline storage.
          </p>
        </aside>
      )}

      {/* Downloaded Tracks List */}
      <section aria-labelledby="downloaded-list-title" className="space-y-3">
        <h2
          id="downloaded-list-title"
          className="text-base font-semibold tracking-[0.04em] text-foreground"
        >
          Downloaded on This Device ({syncedTracks.length})
        </h2>
        {syncedTracks.length === 0 ? (
          <p className="rounded-[3px] border border-border bg-card p-6 text-sm text-muted-foreground">
            No audio files are stored offline yet. Click <strong className="text-foreground">Sync Entire Repo</strong>{' '}
            above or download individual tracks from your Library.
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-[3px] border border-border bg-background">
            {syncedTracks.map((track) => (
              <li key={track.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{track.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {track.artist} · {track.album} ·{' '}
                    <span className="tabular-nums">{formatBytes(track.sizeBytes)}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void evictTrackIds([track.id])}
                  aria-label={`Remove offline copy of ${track.title}`}
                  className="cp-transition inline-flex min-h-[44px] items-center gap-1.5 rounded-[3px] border border-border-strong bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:border-destructive hover:text-destructive"
                >
                  <CheckCircle2 size={14} strokeWidth={1.75} className="text-promo" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Offline Audio?"
        description="This removes all downloaded audio and cover art from this device to free storage. Your tracks remain safely stored in Cloudflare R2."
        confirmLabel="Clear Offline Cache"
        onConfirm={() => {
          setConfirmClearOpen(false);
          void clearAllOffline();
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
