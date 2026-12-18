import { CheckCircle2, CloudDownload, Loader2, WifiOff } from 'lucide-react';
import { computeSyncPercent } from '../../lib/syncEngine.ts';
import { useSyncStore } from '../../stores/syncStore.ts';

interface SyncButtonProps {
  onOpenOfflineView: () => void;
}

export function SyncButton({ onOpenOfflineView }: SyncButtonProps) {
  const isOnline = useSyncStore((s) => s.isOnline);
  const isSyncing = useSyncStore((s) => s.isSyncing);
  const syncProgress = useSyncStore((s) => s.syncProgress);
  const pendingUpdatesCount = useSyncStore((s) => s.pendingUpdatesCount);
  const syncAll = useSyncStore((s) => s.syncAll);

  if (!isOnline) {
    return (
      <button
        type="button"
        onClick={onOpenOfflineView}
        aria-label="Device offline. Open Offline Manager"
        className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] border border-border bg-surface-mist px-4 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground hover:text-foreground"
      >
        <WifiOff size={18} strokeWidth={1.75} aria-hidden="true" />
        <span>Offline</span>
      </button>
    );
  }

  if (isSyncing) {
    const done = syncProgress?.completedCount ?? 0;
    const total = syncProgress?.totalCount ?? 0;
    const pct = syncProgress ? computeSyncPercent(syncProgress) : 0;
    return (
      <button
        type="button"
        onClick={onOpenOfflineView}
        aria-label="Sync in progress. View sync details"
        className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] border border-secondary bg-primary-soft px-3 text-xs font-semibold uppercase tracking-[0.08em] text-on-primary sm:px-4"
      >
        <Loader2 size={18} strokeWidth={1.75} className="animate-spin text-secondary" aria-hidden="true" />
        <span className="tabular-nums">
          {syncProgress?.phase === 'audio' && syncProgress.totalBytes > 0 ? (
            <>
              Syncing <span className="hidden sm:inline">{done}/{total} </span>({pct}%)
            </>
          ) : total > 0 ? (
            `Syncing ${done}/${total}…`
          ) : (
            'Syncing…'
          )}
        </span>
      </button>
    );
  }

  if (pendingUpdatesCount > 0) {
    return (
      <button
        type="button"
        onClick={() => void syncAll('all')}
        className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] border border-primary bg-primary px-5 text-[13px] font-semibold uppercase tracking-[0.08em] text-on-primary hover:bg-primary-hover"
      >
        <CloudDownload size={18} strokeWidth={2} aria-hidden="true" />
        <span className="tabular-nums">Sync ({pendingUpdatesCount})</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void syncAll('all')}
      className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] border border-secondary bg-background px-4 text-xs font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary-soft"
    >
      <CheckCircle2 size={18} strokeWidth={1.75} className="text-accent" aria-hidden="true" />
      <span>Synced</span>
    </button>
  );
}
