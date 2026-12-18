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

const PROGRESS_THROTTLE_MS = 120;

export function computeSyncPercent(progress: SyncProgress): number {
  if (progress.phase === 'done') return 100;
  if (progress.phase === 'manifest') return 5;
  if (progress.totalBytes > 0) {
    return Math.min(100, Math.max(0, Math.round((progress.bytesDownloaded / progress.totalBytes) * 100)));
  }
  if (progress.totalCount > 0) {
    return Math.min(100, Math.max(0, Math.round((progress.completedCount / progress.totalCount) * 100)));
  }
  return 0;
}

export function createProgressResponse(
  res: Response,
  fallbackMimeType: string,
  onBytesLoaded: (loadedBytes: number) => void,
): Response {
  if (!res.body) return res;

  const reader = res.body.getReader();
  let loadedBytes = 0;

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      if (value) {
        loadedBytes += value.byteLength;
        onBytesLoaded(loadedBytes);
        controller.enqueue(value);
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });

  const cacheHeaders = new Headers({
    'Content-Type': res.headers.get('Content-Type') || fallbackMimeType || 'audio/mpeg',
  });
  const contentLength = res.headers.get('Content-Length');
  if (contentLength && !res.headers.has('Content-Encoding')) {
    cacheHeaders.set('Content-Length', contentLength);
  }
  const etag = res.headers.get('ETag');
  if (etag) {
    cacheHeaders.set('ETag', etag);
  }

  return new Response(stream, { status: 200, headers: cacheHeaders });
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

    // 2. Upsert track metadata immediately
    await putLocalTracks(diff.toUpsertTracks);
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
      let completedBytes = 0;
      const inFlightBytes = new Map<string, number>();
      const inFlightTitles = new Map<string, string>();
      let lastEmitTime = 0;

      const emitProgress = (force = false) => {
        const now = Date.now();
        if (!force && now - lastEmitTime < PROGRESS_THROTTLE_MS) return;
        lastEmitTime = now;

        let activeBytes = 0;
        for (const bytes of inFlightBytes.values()) {
          activeBytes += bytes;
        }
        progress.bytesDownloaded = completedBytes + activeBytes;
        const nextTitle = inFlightTitles.values().next();
        progress.currentTrackTitle = nextTitle.done ? null : nextTitle.value;
        onProgress({ ...progress });
      };

      const worker = async () => {
        while (queue.length > 0 && !signal.aborted) {
          const trackId = queue.shift();
          if (!trackId) break;
          const track = remoteTrackMap.get(trackId);
          if (!track) continue;

          inFlightTitles.set(trackId, track.title);
          inFlightBytes.set(trackId, 0);
          await putLocalTrack({ ...track, offlineStatus: 'downloading' });
          emitProgress(true);

          try {
            const res = await fetch(`/api/tracks/${trackId}/audio`, { signal });
            if (res.status === 401) throw new AuthRequiredError();
            if (!res.ok) {
              throw new Error(`HTTP ${res.status}`);
            }

            const headerLen = Number(res.headers.get('Content-Length'));
            if (Number.isFinite(headerLen) && headerLen > 0 && headerLen !== track.sizeBytes) {
              progress.totalBytes += headerLen - track.sizeBytes;
            }

            let streamedBytes = 0;
            const progressRes = createProgressResponse(res, track.mimeType, (loaded) => {
              streamedBytes = loaded;
              inFlightBytes.set(trackId, loaded);
              emitProgress(false);
            });

            await putAudioResponse(trackId, progressRes);
            await putLocalTrack({
              ...track,
              offlineStatus: 'synced',
              downloadedAt: new Date().toISOString(),
              localSizeBytes: streamedBytes || track.sizeBytes,
              lastError: undefined,
            });

            inFlightBytes.delete(trackId);
            inFlightTitles.delete(trackId);
            completedBytes += streamedBytes || track.sizeBytes;
            progress.completedCount++;
            await onTracksUpdated?.();
            emitProgress(true);
          } catch (err) {
            inFlightBytes.delete(trackId);
            inFlightTitles.delete(trackId);
            if (signal.aborted || (err as Error).name === 'AbortError') {
              await putLocalTrack({ ...track, offlineStatus: 'remote' });
              emitProgress(true);
              throw err;
            }
            if (err instanceof AuthRequiredError) {
              await putLocalTrack({ ...track, offlineStatus: 'remote' });
              emitProgress(true);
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
            emitProgress(true);
          }
        }
      };

      try {
        await Promise.all(Array.from({ length: concurrency }, () => worker()));
      } catch (err) {
        if (signal.aborted || (err as Error).name === 'AbortError') {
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
