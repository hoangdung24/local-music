import { CheckCircle2, CloudDownload, Loader2, WifiOff } from 'lucide-react';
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
        className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-muted px-3.5 py-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <WifiOff size={18} strokeWidth={1.75} aria-hidden="true" />
        <span>Offline</span>
      </button>
    );
  }

  if (isSyncing) {
    const done = syncProgress?.completedCount ?? 0;
    const total = syncProgress?.totalCount ?? 0;
    return (
      <button
        type="button"
        onClick={onOpenOfflineView}
        aria-label="Sync in progress. View sync details"
        className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-secondary bg-primary px-3.5 py-2 text-sm font-semibold text-foreground"
      >
        <Loader2 size={18} strokeWidth={1.75} className="animate-spin text-accent" aria-hidden="true" />
        <span className="tabular-nums">
          {total > 0 ? `Syncing ${done}/${total}…` : 'Syncing…'}
        </span>
      </button>
    );
  }

  if (pendingUpdatesCount > 0) {
    return (
      <button
        type="button"
        onClick={() => void syncAll('all')}
        className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:opacity-90"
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
      className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground hover:bg-muted"
    >
      <CheckCircle2 size={18} strokeWidth={1.75} className="text-accent" aria-hidden="true" />
      <span>Synced</span>
    </button>
  );
}
