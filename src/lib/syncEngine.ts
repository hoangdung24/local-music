import type { LocalTrack, SyncManifest, Track } from '../shared/types.ts';
import {
  deleteAudio,
  listCachedAudioIds,
  listCachedCoverHashes,
  putAudioResponse,
  putCoverResponse,
  requestPersistentStorage,
} from './audioCache.ts';
import {
  deleteLocalTracks,
  getAllLocalTracks,
  putLocalTrack,
  putLocalTracks,
  replaceLocalPlaylists,
  setMeta,
} from './db.ts';

export class AuthRequiredError extends Error {
  readonly scope: 'read' | 'upload';

  constructor(
    message = 'Sign in required to sync with Cloudflare.',
    scope: 'read' | 'upload' = 'read',
  ) {
    super(message);
    this.name = 'AuthRequiredError';
    this.scope = scope;
  }
}

export interface SyncDiffResult {
  toDeleteIds: string[];
  toUpsertTracks: LocalTrack[];
  toDownloadTrackIds: string[];
  toDownloadCoverHashes: string[];
  totalDownloadBytes: number;
}

export interface ComputeSyncDiffOptions {
  mode?: 'all' | 'metadata-only' | 'tracks';
  targetTrackIds?: string[];
}

export function computeSyncDiff(
  manifest: SyncManifest,
  localTracks: LocalTrack[],
  cachedAudioIds: Set<string>,
  cachedCoverHashes: Set<string>,
  options: ComputeSyncDiffOptions = {},
): SyncDiffResult {
  const mode = options.mode ?? 'all';
  const targetSet = options.targetTrackIds ? new Set(options.targetTrackIds) : null;

  const localMap = new Map<string, LocalTrack>(localTracks.map((t) => [t.id, t]));
  const remoteIds = new Set<string>(manifest.tracks.map((t) => t.id));
  const deleteSet = new Set<string>(manifest.deletedTrackIds);

  // Also prune any local track that no longer exists in remote manifest
  for (const local of localTracks) {
    if (!remoteIds.has(local.id)) {
      deleteSet.add(local.id);
    }
  }

  const toUpsertTracks: LocalTrack[] = [];
  const toDownloadTrackIds: string[] = [];
  const coverHashSet = new Set<string>();
  let totalDownloadBytes = 0;

  for (const remote of manifest.tracks) {
    const existing = localMap.get(remote.id);
    const isAudioCached = cachedAudioIds.has(remote.id);
    const isTarget = targetSet ? targetSet.has(remote.id) : mode === 'all';

    // Determine accurate local offline status (self-healing if Cache API evicted file)
    let offlineStatus: LocalTrack['offlineStatus'] = 'remote';
    if (isAudioCached) {
      offlineStatus = 'synced';
    } else if (existing?.offlineStatus === 'error') {
      offlineStatus = 'error';
    }

    const merged: LocalTrack = {
      ...remote,
      offlineStatus,
      downloadedAt: isAudioCached ? existing?.downloadedAt : undefined,
      localSizeBytes: isAudioCached ? (existing?.localSizeBytes ?? remote.sizeBytes) : undefined,
      lastError: isAudioCached ? undefined : existing?.lastError,
    };

    const metadataChanged =
      !existing ||
      existing.version !== remote.version ||
      existing.updatedAt !== remote.updatedAt ||
      existing.offlineStatus !== merged.offlineStatus;

    if (metadataChanged) {
      toUpsertTracks.push(merged);
    }

    if (remote.coverKey && !cachedCoverHashes.has(remote.coverKey)) {
      coverHashSet.add(remote.coverKey);
    }

    if (mode !== 'metadata-only' && isTarget && !isAudioCached) {
      toDownloadTrackIds.push(remote.id);
      totalDownloadBytes += remote.sizeBytes;
    }
  }

  return {
    toDeleteIds: [...deleteSet],
    toUpsertTracks,
    toDownloadTrackIds,
    toDownloadCoverHashes: [...coverHashSet],
    totalDownloadBytes,
  };
}

export interface SyncProgress {
  phase: 'manifest' | 'covers' | 'audio' | 'done' | 'cancelled';
  completedCount: number;
  totalCount: number;
  bytesDownloaded: number;
  totalBytes: number;
  currentTrackTitle: string | null;
  errors: Array<{ trackId: string; title: string; message: string }>;
}

async function fetchJsonWithAuth<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (res.status === 401) {
    throw new AuthRequiredError();
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `Request failed with status ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export class SyncController {
  private abortController: AbortController | null = null;

  abort(): void {
    this.abortController?.abort();
    this.abortController = null;
  }

  async fetchManifest(signal?: AbortSignal): Promise<SyncManifest> {
    return fetchJsonWithAuth<SyncManifest>('/api/sync/manifest', signal);
  }

  async sync(
    options: ComputeSyncDiffOptions,
    onProgress: (progress: SyncProgress) => void,
    onTracksUpdated?: () => Promise<void> | void,
  ): Promise<SyncProgress> {
    this.abort();
    const controller = new AbortController();
    this.abortController = controller;
    const { signal } = controller;

    const progress: SyncProgress = {
      phase: 'manifest',
      completedCount: 0,
      totalCount: 0,
      bytesDownloaded: 0,
      totalBytes: 0,
      currentTrackTitle: null,
      errors: [],
    };
    onProgress({ ...progress });

    await requestPersistentStorage();

    const manifest = await this.fetchManifest(signal);
    const [localTracks, cachedAudioIds, cachedCoverHashes] = await Promise.all([
      getAllLocalTracks(),
      listCachedAudioIds(),
      listCachedCoverHashes(),
    ]);

    const diff = computeSyncDiff(manifest, localTracks, cachedAudioIds, cachedCoverHashes, options);

    // 1. Prune deleted tracks from Cache API + IndexedDB
    if (diff.toDeleteIds.length > 0) {
      await Promise.all(diff.toDeleteIds.map((id) => deleteAudio(id)));
      await deleteLocalTracks(diff.toDeleteIds);
    }

    // 2. Upsert metadata & playlists immediately
    await putLocalTracks(diff.toUpsertTracks);
    await replaceLocalPlaylists(manifest.playlists);
    await onTracksUpdated?.();

    const remoteTrackMap = new Map<string, Track>(manifest.tracks.map((t) => [t.id, t]));
    progress.totalCount = diff.toDownloadTrackIds.length;
    progress.totalBytes = diff.totalDownloadBytes;

    // 3. Download missing deduplicated cover art first
    if (diff.toDownloadCoverHashes.length > 0) {
      progress.phase = 'covers';
      onProgress({ ...progress });
      for (const hash of diff.toDownloadCoverHashes) {
        if (signal.aborted) break;
        try {
          const res = await fetch(`/api/covers/${hash}`, { signal });
          if (res.status === 401) throw new AuthRequiredError();
          if (res.ok) {
            await putCoverResponse(hash, res);
          }
        } catch (err) {
          if ((err as Error).name === 'AbortError' || err instanceof AuthRequiredError) throw err;
        }
      }
    }

    // 4. Download audio files with 2-way concurrency pool
    if (diff.toDownloadTrackIds.length > 0 && !signal.aborted) {
      progress.phase = 'audio';
      onProgress({ ...progress });

      const queue = [...diff.toDownloadTrackIds];
      const concurrency = 2;

      const worker = async () => {
        while (queue.length > 0 && !signal.aborted) {
          const trackId = queue.shift();
          if (!trackId) break;
          const track = remoteTrackMap.get(trackId);
          if (!track) continue;

          progress.currentTrackTitle = track.title;
          await putLocalTrack({ ...track, offlineStatus: 'downloading' });
          onProgress({ ...progress });

          try {
            const res = await fetch(`/api/tracks/${trackId}/audio`, { signal });
            if (res.status === 401) throw new AuthRequiredError();
            if (!res.ok) {
              throw new Error(`HTTP ${res.status}`);
            }
            await putAudioResponse(trackId, res);
            await putLocalTrack({
              ...track,
              offlineStatus: 'synced',
              downloadedAt: new Date().toISOString(),
              localSizeBytes: track.sizeBytes,
              lastError: undefined,
            });
            progress.completedCount++;
            progress.bytesDownloaded += track.sizeBytes;
            await onTracksUpdated?.();
            onProgress({ ...progress });
          } catch (err) {
            if ((err as Error).name === 'AbortError') {
              await putLocalTrack({ ...track, offlineStatus: 'remote' });
              throw err;
            }
            if (err instanceof AuthRequiredError) {
              await putLocalTrack({ ...track, offlineStatus: 'remote' });
              throw err;
            }
            const message = err instanceof Error ? err.message : 'Download failed';
            await putLocalTrack({
              ...track,
              offlineStatus: 'error',
              lastError: message,
            });
            progress.completedCount++;
            progress.errors.push({ trackId, title: track.title, message });
            await onTracksUpdated?.();
            onProgress({ ...progress });
          }
        }
      };

      try {
        await Promise.all(Array.from({ length: concurrency }, () => worker()));
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          progress.phase = 'cancelled';
          progress.currentTrackTitle = null;
          onProgress({ ...progress });
          return progress;
        }
        throw err;
      }
    }

    const syncedAt = new Date().toISOString();
    await setMeta('lastSyncedAt', syncedAt);
    progress.phase = signal.aborted ? 'cancelled' : 'done';
    progress.currentTrackTitle = null;
    onProgress({ ...progress });
    return progress;
  }
}

export const syncController = new SyncController();
