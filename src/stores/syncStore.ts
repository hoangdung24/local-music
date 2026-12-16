import { create } from 'zustand';
import type { AuthStatus } from '../shared/types.ts';
import {
  clearAllOfflineMedia,
  deleteAudio,
  getStorageStats,
  listCachedAudioIds,
  listCachedCoverHashes,
  type StorageStats,
} from '../lib/audioCache.ts';
import { getAllLocalTracks, getMeta, putLocalTrack, putLocalTracks } from '../lib/db.ts';
import {
  AuthRequiredError,
  computeSyncDiff,
  syncController,
  type SyncProgress,
} from '../lib/syncEngine.ts';
import { useLibraryStore } from './libraryStore.ts';

export interface AppToast {
  id: string;
  kind: 'info' | 'success' | 'error';
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface SyncState {
  isOnline: boolean;
  authStatus: AuthStatus;
  authDialogOpen: boolean;
  authDialogMode: 'read' | 'upload';
  isSyncing: boolean;
  syncProgress: SyncProgress | null;
  pendingUpdatesCount: number;
  pendingUpdatesBytes: number;
  lastSyncedAt: string | null;
  storageStats: StorageStats;
  statusAnnouncement: string;
  toasts: AppToast[];

  initNetworkAndStorage: () => Promise<void>;
  refreshStorageStats: () => Promise<void>;
  checkAuth: () => Promise<AuthStatus>;
  login: (passphrase: string) => Promise<void>;
  logout: () => Promise<void>;
  unlockUploads: (key: string) => Promise<void>;
  lockUploads: () => Promise<void>;
  openAuthDialog: (mode?: 'read' | 'upload') => void;
  closeAuthDialog: () => void;
  checkRemoteDiff: () => Promise<void>;
  syncAll: (mode?: 'all' | 'metadata-only') => Promise<void>;
  downloadTrackIds: (trackIds: string[]) => Promise<void>;
  evictTrackIds: (trackIds: string[]) => Promise<void>;
  clearAllOffline: () => Promise<void>;
  cancelSync: () => void;
  announce: (message: string) => void;
  pushToast: (toast: Omit<AppToast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

export const useSyncStore = create<SyncState>((set, get) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  authStatus: {
    authenticated: true,
    authRequired: false,
    uploadAuthorized: false,
    uploadConfigured: true,
  },
  authDialogOpen: false,
  authDialogMode: 'read',
  isSyncing: false,
  syncProgress: null,
  pendingUpdatesCount: 0,
  pendingUpdatesBytes: 0,
  lastSyncedAt: null,
  storageStats: {
    quotaBytes: null,
    usageBytes: null,
    persisted: false,
    cachedTrackCount: 0,
    cachedAudioBytes: 0,
  },
  statusAnnouncement: '',
  toasts: [],

  announce: (message) => set({ statusAnnouncement: message }),

  pushToast: (toast) => {
    const id = crypto.randomUUID();
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    // Per WCAG 2.2.2: toasts with actions or errors persist until dismissed.
    if (toast.kind !== 'error' && !toast.actionLabel) {
      setTimeout(() => {
        get().dismissToast(id);
      }, 4500);
    }
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  initNetworkAndStorage: async () => {
    const updateOnline = () => {
      const online = navigator.onLine;
      document.body.dataset.connectionStatus = online ? 'online' : 'offline';
      set({ isOnline: online });
      if (online) {
        void get().checkRemoteDiff();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', updateOnline);
      window.addEventListener('offline', updateOnline);
      document.body.dataset.connectionStatus = navigator.onLine ? 'online' : 'offline';
    }

    const lastSyncedAt = await getMeta<string>('lastSyncedAt');
    set({ lastSyncedAt });
    await get().refreshStorageStats();

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      await get().checkAuth();
      void get().checkRemoteDiff();
    }
  },

  refreshStorageStats: async () => {
    const tracks = useLibraryStore.getState().tracks;
    const stats = await getStorageStats(tracks);
    set({ storageStats: stats });
  },

  checkAuth: async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (!res.ok) return get().authStatus;
      const status = (await res.json()) as AuthStatus;
      set({ authStatus: status });
      return status;
    } catch {
      return get().authStatus;
    }
  },

  login: async (passphrase) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passphrase }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<AuthStatus> & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Sign in failed.');
    }
    set((s) => ({
      authStatus: {
        ...s.authStatus,
        authenticated: true,
        authRequired: data.authRequired ?? true,
        uploadAuthorized: data.uploadAuthorized ?? s.authStatus.uploadAuthorized,
        uploadConfigured: data.uploadConfigured ?? s.authStatus.uploadConfigured,
      },
      authDialogOpen: false,
    }));
    get().pushToast({ kind: 'success', message: 'Connected to Cloudflare repository.' });
    void get().checkRemoteDiff();
  },

  logout: async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    set((s) => ({
      authStatus: { ...s.authStatus, authenticated: false, authRequired: true },
    }));
  },

  unlockUploads: async (key) => {
    const res = await fetch('/api/auth/upload-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<AuthStatus> & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Invalid owner upload key.');
    }
    set((s) => ({
      authStatus: {
        ...s.authStatus,
        uploadAuthorized: true,
        uploadConfigured: data.uploadConfigured ?? true,
      },
      authDialogOpen: false,
    }));
    get().pushToast({ kind: 'success', message: 'Owner upload access unlocked.' });
  },

  lockUploads: async () => {
    await fetch('/api/auth/upload-logout', { method: 'POST' }).catch(() => {});
    set((s) => ({
      authStatus: { ...s.authStatus, uploadAuthorized: false },
    }));
    get().pushToast({ kind: 'info', message: 'Uploads locked.' });
  },

  openAuthDialog: (mode = 'read') => set({ authDialogOpen: true, authDialogMode: mode }),
  closeAuthDialog: () => set({ authDialogOpen: false }),

  checkRemoteDiff: async () => {
    if (!navigator.onLine) return;
    try {
      const manifest = await syncController.fetchManifest();
      const [localTracks, cachedAudioIds, cachedCoverHashes] = await Promise.all([
        getAllLocalTracks(),
        listCachedAudioIds(),
        listCachedCoverHashes(),
      ]);
      const diff = computeSyncDiff(manifest, localTracks, cachedAudioIds, cachedCoverHashes, {
        mode: 'all',
      });
      set({
        pendingUpdatesCount: diff.toDownloadTrackIds.length + diff.toDeleteIds.length,
        pendingUpdatesBytes: diff.totalDownloadBytes,
      });
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        set((s) => ({
          authStatus: { ...s.authStatus, authenticated: false, authRequired: true },
        }));
      }
    }
  },

  syncAll: async (mode = 'all') => {
    if (!navigator.onLine) {
      get().pushToast({
        kind: 'info',
        message: 'You are offline. Showing locally synced tracks.',
      });
      return;
    }
    if (get().isSyncing) return;

    set({ isSyncing: true });
    get().announce('Syncing library with Cloudflare…');

    try {
      const result = await syncController.sync(
        { mode },
        (progress) => set({ syncProgress: progress }),
        () => useLibraryStore.getState().refreshFromLocal(),
      );
      const lastSyncedAt = await getMeta<string>('lastSyncedAt');
      set({
        isSyncing: false,
        lastSyncedAt,
        pendingUpdatesCount: mode === 'all' && result.phase === 'done' ? result.errors.length : get().pendingUpdatesCount,
        pendingUpdatesBytes: mode === 'all' && result.phase === 'done' ? 0 : get().pendingUpdatesBytes,
      });
      await get().refreshStorageStats();

      if (result.phase === 'cancelled') {
        get().announce('Sync cancelled.');
        get().pushToast({ kind: 'info', message: 'Sync cancelled. Completed tracks were kept.' });
      } else if (result.errors.length > 0) {
        get().announce(`Sync finished with ${result.errors.length} failed tracks.`);
        get().pushToast({
          kind: 'error',
          message: `Synced with ${result.errors.length} track download failure(s). Retry sync when ready.`,
        });
      } else {
        get().announce('Library synced to device.');
        get().pushToast({
          kind: 'success',
          message:
            result.totalCount > 0
              ? `Synced ${result.totalCount} track${result.totalCount === 1 ? '' : 's'} for offline playback.`
              : 'Library is already up to date.',
        });
      }
    } catch (err) {
      set({ isSyncing: false });
      if (err instanceof AuthRequiredError) {
        set((s) => ({
          authStatus: { ...s.authStatus, authenticated: false, authRequired: true },
          authDialogOpen: true,
          authDialogMode: err.scope,
        }));
        return;
      }
      const message = err instanceof Error ? err.message : 'Sync failed.';
      get().announce(`Sync failed: ${message}`);
      get().pushToast({ kind: 'error', message: `Sync failed: ${message}` });
    }
  },

  downloadTrackIds: async (trackIds) => {
    if (trackIds.length === 0) return;
    if (!navigator.onLine) {
      get().pushToast({ kind: 'error', message: 'Cannot download tracks while offline.' });
      return;
    }
    if (get().isSyncing) return;

    set({ isSyncing: true });
    try {
      const result = await syncController.sync(
        { mode: 'tracks', targetTrackIds: trackIds },
        (progress) => set({ syncProgress: progress }),
        () => useLibraryStore.getState().refreshFromLocal(),
      );
      set({ isSyncing: false });
      await get().refreshStorageStats();
      void get().checkRemoteDiff();
      if (result.errors.length === 0 && result.phase === 'done') {
        get().pushToast({
          kind: 'success',
          message: `Downloaded ${trackIds.length} track${trackIds.length === 1 ? '' : 's'} offline.`,
        });
      }
    } catch (err) {
      set({ isSyncing: false });
      if (err instanceof AuthRequiredError) {
        set((s) => ({
          authStatus: { ...s.authStatus, authenticated: false, authRequired: true },
          authDialogOpen: true,
          authDialogMode: err.scope,
        }));
        return;
      }
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Download failed.',
      });
    }
  },

  evictTrackIds: async (trackIds) => {
    if (trackIds.length === 0) return;
    const allTracks = await getAllLocalTracks();
    const idSet = new Set(trackIds);
    const updated = [];
    for (const track of allTracks) {
      if (idSet.has(track.id)) {
        await deleteAudio(track.id);
        updated.push({
          ...track,
          offlineStatus: 'remote' as const,
          downloadedAt: undefined,
          localSizeBytes: undefined,
        });
      }
    }
    await putLocalTracks(updated);
    await useLibraryStore.getState().refreshFromLocal();
    await get().refreshStorageStats();
    void get().checkRemoteDiff();
    get().announce('Removed local offline copies.');
    get().pushToast({
      kind: 'info',
      message: `Removed ${trackIds.length} local download${trackIds.length === 1 ? '' : 's'} to free space.`,
    });
  },

  clearAllOffline: async () => {
    await clearAllOfflineMedia();
    const allTracks = await getAllLocalTracks();
    await Promise.all(
      allTracks.map((t) =>
        putLocalTrack({
          ...t,
          offlineStatus: 'remote',
          downloadedAt: undefined,
          localSizeBytes: undefined,
        }),
      ),
    );
    await useLibraryStore.getState().refreshFromLocal();
    await get().refreshStorageStats();
    void get().checkRemoteDiff();
    get().announce('Cleared all offline audio from device.');
    get().pushToast({ kind: 'info', message: 'Cleared all offline audio from this device.' });
  },

  cancelSync: () => {
    syncController.abort();
  },
}));
