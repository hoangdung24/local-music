export const AUDIO_CACHE_NAME = 'offline-audio-v1';
export const COVER_CACHE_NAME = 'offline-covers-v1';

const AUDIO_PREFIX = '/offline-cache/audio/';
const COVER_PREFIX = '/offline-cache/covers/';

export function audioCacheKey(trackId: string): string {
  return `${AUDIO_PREFIX}${trackId}`;
}

export function coverCacheKey(coverHash: string): string {
  return `${COVER_PREFIX}${coverHash}`;
}

function hasCacheApi(): boolean {
  return typeof caches !== 'undefined';
}

export async function putAudioResponse(trackId: string, response: Response): Promise<void> {
  if (!hasCacheApi()) return;
  const cache = await caches.open(AUDIO_CACHE_NAME);
  await cache.put(audioCacheKey(trackId), response);
}

export async function putAudioBlob(trackId: string, blob: Blob, mimeType: string): Promise<void> {
  const response = new Response(blob, {
    status: 200,
    headers: {
      'Content-Type': mimeType || blob.type || 'audio/mpeg',
      'Content-Length': String(blob.size),
    },
  });
  await putAudioResponse(trackId, response);
}

export async function getAudioBlob(trackId: string): Promise<Blob | null> {
  if (!hasCacheApi()) return null;
  const cache = await caches.open(AUDIO_CACHE_NAME);
  const res = await cache.match(audioCacheKey(trackId));
  if (!res) return null;
  return res.blob();
}

export async function deleteAudio(trackId: string): Promise<void> {
  if (!hasCacheApi()) return;
  const cache = await caches.open(AUDIO_CACHE_NAME);
  await cache.delete(audioCacheKey(trackId));
}

export async function listCachedAudioIds(): Promise<Set<string>> {
  if (!hasCacheApi()) return new Set();
  const cache = await caches.open(AUDIO_CACHE_NAME);
  const requests = await cache.keys();
  const ids = new Set<string>();
  for (const req of requests) {
    const url = new URL(req.url);
    if (url.pathname.startsWith(AUDIO_PREFIX)) {
      ids.add(url.pathname.slice(AUDIO_PREFIX.length));
    }
  }
  return ids;
}

export async function putCoverResponse(coverHash: string, response: Response): Promise<void> {
  if (!hasCacheApi()) return;
  const cache = await caches.open(COVER_CACHE_NAME);
  await cache.put(coverCacheKey(coverHash), response);
}

export async function putCoverBlob(coverHash: string, blob: Blob, mimeType: string): Promise<void> {
  const response = new Response(blob, {
    status: 200,
    headers: {
      'Content-Type': mimeType || blob.type || 'image/jpeg',
      'Content-Length': String(blob.size),
    },
  });
  await putCoverResponse(coverHash, response);
}

export async function getCoverBlob(coverHash: string): Promise<Blob | null> {
  if (!hasCacheApi()) return null;
  const cache = await caches.open(COVER_CACHE_NAME);
  const res = await cache.match(coverCacheKey(coverHash));
  if (!res) return null;
  return res.blob();
}

export async function listCachedCoverHashes(): Promise<Set<string>> {
  if (!hasCacheApi()) return new Set();
  const cache = await caches.open(COVER_CACHE_NAME);
  const requests = await cache.keys();
  const hashes = new Set<string>();
  for (const req of requests) {
    const url = new URL(req.url);
    if (url.pathname.startsWith(COVER_PREFIX)) {
      hashes.add(url.pathname.slice(COVER_PREFIX.length));
    }
  }
  return hashes;
}

export async function clearAllOfflineMedia(): Promise<void> {
  if (!hasCacheApi()) return;
  await Promise.all([caches.delete(AUDIO_CACHE_NAME), caches.delete(COVER_CACHE_NAME)]);
  for (const url of coverUrlRegistry.values()) {
    URL.revokeObjectURL(url);
  }
  coverUrlRegistry.clear();
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export interface StorageStats {
  quotaBytes: number | null;
  usageBytes: number | null;
  persisted: boolean;
  cachedTrackCount: number;
  cachedAudioBytes: number;
}

export async function getStorageStats(
  tracks: Array<{ id: string; sizeBytes: number }>,
): Promise<StorageStats> {
  const cachedIds = await listCachedAudioIds();
  let cachedAudioBytes = 0;
  let cachedTrackCount = 0;
  for (const t of tracks) {
    if (cachedIds.has(t.id)) {
      cachedTrackCount++;
      cachedAudioBytes += t.sizeBytes;
    }
  }

  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;
  let persisted = false;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        quotaBytes = est.quota ?? null;
        usageBytes = est.usage ?? null;
      }
      if (navigator.storage.persisted) {
        persisted = await navigator.storage.persisted();
      }
    } catch {
      // Ignore storage estimate errors in restricted contexts
    }
  }

  return {
    quotaBytes,
    usageBytes,
    persisted,
    cachedTrackCount,
    cachedAudioBytes,
  };
}

// In-memory cover URL cache so album artwork is not repeatedly decoded
const coverUrlRegistry = new Map<string, string>();
const coverUrlInflight = new Map<string, Promise<string | null>>();

export async function resolveCoverUrl(coverHash: string | null): Promise<string | null> {
  if (!coverHash) return null;
  const cached = coverUrlRegistry.get(coverHash);
  if (cached) return cached;

  const inflight = coverUrlInflight.get(coverHash);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const blob = await getCoverBlob(coverHash);
      if (blob) {
        const url = URL.createObjectURL(blob);
        coverUrlRegistry.set(coverHash, url);
        return url;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        const res = await fetch(`/api/covers/${coverHash}`);
        if (res.ok) {
          const clone = res.clone();
          await putCoverResponse(coverHash, clone);
          const downloadedBlob = await res.blob();
          const url = URL.createObjectURL(downloadedBlob);
          coverUrlRegistry.set(coverHash, url);
          return url;
        }
      }
      return null;
    } catch {
      return null;
    } finally {
      coverUrlInflight.delete(coverHash);
    }
  })();

  coverUrlInflight.set(coverHash, promise);
  return promise;
}
