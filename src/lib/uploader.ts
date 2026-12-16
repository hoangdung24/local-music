import type {
  MultipartInitResponse,
  MultipartPartResult,
  Track,
  UploadMetadata,
} from '../shared/types.ts';
import { putAudioBlob, putCoverBlob } from './audioCache.ts';
import { putLocalTrack } from './db.ts';
import type { ParsedUploadFile } from './metadataParser.ts';
import { AuthRequiredError } from './syncEngine.ts';

const DIRECT_UPLOAD_LIMIT = 25 * 1024 * 1024; // 25 MB
const MULTIPART_CHUNK_SIZE = 10 * 1024 * 1024; // 10 MB

export interface UploadResult {
  track: Track;
  duplicate: boolean;
}

async function throwIfWriteAuthError(res: Response): Promise<void> {
  if (res.status === 401) {
    const data = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
    const scope = data.code === 'UPLOAD_KEY_REQUIRED' ? 'upload' : 'upload';
    throw new AuthRequiredError(data.error || 'Owner upload key required.', scope);
  }
  if (res.status === 503) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(
      data.error || 'Uploads are disabled on the server. Configure UPLOAD_KEY in Cloudflare Worker secrets.',
    );
  }
}

async function ensureCoverUploaded(item: ParsedUploadFile): Promise<string | null> {
  if (!item.coverHash || !item.coverBlob) return null;
  const headRes = await fetch(`/api/covers/${item.coverHash}`, { method: 'HEAD' });
  if (headRes.status === 401) throw new AuthRequiredError('Sign in required.', 'read');
  if (headRes.status === 404) {
    const putRes = await fetch(`/api/covers/${item.coverHash}`, {
      method: 'PUT',
      headers: { 'Content-Type': item.coverMimeType || 'image/jpeg' },
      body: item.coverBlob,
    });
    await throwIfWriteAuthError(putRes);
    if (!putRes.ok) {
      throw new Error(`Cover upload failed (${putRes.status}).`);
    }
  }
  return item.coverHash;
}

export async function uploadParsedTrack(
  item: ParsedUploadFile,
  options: {
    keepOffline: boolean;
    onProgress: (percent: number) => void;
    signal?: AbortSignal;
  },
): Promise<UploadResult> {
  options.onProgress(5);
  const coverKey = await ensureCoverUploaded(item);

  const meta: UploadMetadata = {
    title: item.title,
    artist: item.artist,
    album: item.album,
    albumArtist: item.albumArtist,
    trackNumber: item.trackNumber,
    discNumber: item.discNumber,
    year: item.year,
    durationSec: item.durationSec,
    mimeType: item.mimeType,
    fileExt: item.fileExt,
    sizeBytes: item.sizeBytes,
    sha256: item.sha256,
    coverKey,
  };

  let result: UploadResult;

  if (item.sizeBytes <= DIRECT_UPLOAD_LIMIT) {
    options.onProgress(20);
    const res = await fetch('/api/tracks/upload', {
      method: 'POST',
      headers: {
        'Content-Type': item.mimeType,
        'X-Track-Meta': encodeURIComponent(JSON.stringify(meta)),
      },
      body: item.file,
      signal: options.signal,
    });
    await throwIfWriteAuthError(res);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Upload failed (${res.status}).`);
    }
    result = (await res.json()) as UploadResult;
    options.onProgress(90);
  } else {
    const initRes = await fetch('/api/uploads/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sha256: item.sha256,
        fileExt: item.fileExt,
        mimeType: item.mimeType,
      }),
      signal: options.signal,
    });
    await throwIfWriteAuthError(initRes);
    if (!initRes.ok) {
      throw new Error(`Failed to initialize multipart upload (${initRes.status}).`);
    }
    const init = (await initRes.json()) as MultipartInitResponse;

    if (init.duplicate && init.track) {
      result = { track: init.track, duplicate: true };
    } else if (init.uploadId && init.trackId && init.r2Key) {
      const totalParts = Math.ceil(item.sizeBytes / MULTIPART_CHUNK_SIZE);
      const parts: MultipartPartResult[] = [];

      try {
        for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
          const start = (partNumber - 1) * MULTIPART_CHUNK_SIZE;
          const end = Math.min(start + MULTIPART_CHUNK_SIZE, item.sizeBytes);
          const chunk = item.file.slice(start, end);

          const partRes = await fetch(
            `/api/uploads/${init.uploadId}/part/${partNumber}?r2Key=${encodeURIComponent(init.r2Key)}`,
            {
              method: 'PUT',
              body: chunk,
              signal: options.signal,
            },
          );
          await throwIfWriteAuthError(partRes);
          if (!partRes.ok) {
            throw new Error(`Chunk ${partNumber}/${totalParts} failed (${partRes.status}).`);
          }
          const partData = (await partRes.json()) as MultipartPartResult;
          parts.push(partData);
          options.onProgress(Math.round(10 + (partNumber / totalParts) * 80));
        }

        const completeRes = await fetch(`/api/uploads/${init.uploadId}/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trackId: init.trackId,
            r2Key: init.r2Key,
            parts,
            metadata: meta,
          }),
          signal: options.signal,
        });
        await throwIfWriteAuthError(completeRes);
        if (!completeRes.ok) {
          throw new Error(`Failed to finalize upload (${completeRes.status}).`);
        }
        const completed = (await completeRes.json()) as { track: Track };
        result = { track: completed.track, duplicate: false };
      } catch (err) {
        await fetch(
          `/api/uploads/${init.uploadId}?r2Key=${encodeURIComponent(init.r2Key)}`,
          { method: 'DELETE' },
        ).catch(() => {});
        throw err;
      }
    } else {
      throw new Error('Invalid multipart initialization response.');
    }
  }

  if (options.keepOffline) {
    await putAudioBlob(result.track.id, item.file, item.mimeType);
    if (item.coverHash && item.coverBlob) {
      await putCoverBlob(item.coverHash, item.coverBlob, item.coverMimeType || 'image/jpeg');
    }
    await putLocalTrack({
      ...result.track,
      offlineStatus: 'synced',
      downloadedAt: new Date().toISOString(),
      localSizeBytes: result.track.sizeBytes,
    });
  } else {
    await putLocalTrack({
      ...result.track,
      offlineStatus: 'remote',
    });
  }

  options.onProgress(100);
  return result;
}
