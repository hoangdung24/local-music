import { Hono } from 'hono';
import type { WorkerEnv } from '../env.ts';
import type { Track, UploadMetadata } from '../../shared/types.ts';
import { mapTrackRow, type TrackRow } from './sync.ts';

export interface ParsedByteRange {
  offset: number;
  length: number;
  end: number;
}

export function parseRangeHeader(
  rangeHeader: string | undefined,
  totalSize: number,
): ParsedByteRange | 'invalid' | null {
  if (!rangeHeader) return null;
  if (!rangeHeader.startsWith('bytes=') || totalSize <= 0) return 'invalid';

  const spec = rangeHeader.slice('bytes='.length).split(',')[0]?.trim();
  if (!spec || !spec.includes('-')) return 'invalid';

  const [startStr, endStr] = spec.split('-', 2);

  // Suffix range: bytes=-500
  if (startStr === '') {
    const suffixLen = Number(endStr);
    if (!Number.isInteger(suffixLen) || suffixLen <= 0) return 'invalid';
    const clampedLen = Math.min(suffixLen, totalSize);
    const offset = totalSize - clampedLen;
    return { offset, length: clampedLen, end: totalSize - 1 };
  }

  const start = Number(startStr);
  if (!Number.isInteger(start) || start < 0 || start >= totalSize) return 'invalid';

  if (endStr === '') {
    return { offset: start, length: totalSize - start, end: totalSize - 1 };
  }

  const rawEnd = Number(endStr);
  if (!Number.isInteger(rawEnd) || rawEnd < start) return 'invalid';
  const end = Math.min(rawEnd, totalSize - 1);
  return { offset: start, length: end - start + 1, end };
}

function sanitizeExt(ext: string): string {
  const cleaned = ext.replace(/[^a-z0-9]/gi, '').toLowerCase();
  return cleaned || 'mp3';
}

async function insertTrackRecord(
  db: D1Database,
  id: string,
  r2Key: string,
  meta: UploadMetadata,
): Promise<Track> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO tracks (
        id, title, artist, album, album_artist, track_number, disc_number, year,
        duration_sec, mime_type, file_ext, size_bytes, sha256, r2_key, cover_key,
        version, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .bind(
      id,
      meta.title.trim() || 'Untitled Track',
      meta.artist.trim() || 'Unknown Artist',
      meta.album.trim() || 'Unknown Album',
      meta.albumArtist?.trim() || null,
      meta.trackNumber ?? null,
      meta.discNumber ?? null,
      meta.year ?? null,
      meta.durationSec ?? 0,
      meta.mimeType || 'audio/mpeg',
      sanitizeExt(meta.fileExt),
      meta.sizeBytes,
      meta.sha256,
      r2Key,
      meta.coverKey ?? null,
      now,
      now,
    )
    .run();

  const row = await db.prepare(`SELECT * FROM tracks WHERE id = ?`).bind(id).first<TrackRow>();
  if (!row) {
    throw new Error('Failed to load inserted track.');
  }
  return mapTrackRow(row);
}

export const trackRoutes = new Hono<{ Bindings: WorkerEnv }>();

trackRoutes.get('/', async (c) => {
  const q = c.req.query('q')?.trim().toLowerCase();
  const rows = await c.env.DB.prepare(
    `SELECT * FROM tracks WHERE deleted_at IS NULL ORDER BY album ASC, disc_number ASC, track_number ASC, title ASC`,
  ).all<TrackRow>();

  let tracks = (rows.results ?? []).map(mapTrackRow);
  if (q) {
    tracks = tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q),
    );
  }
  return c.json({ tracks });
});

trackRoutes.get('/:id/audio', async (c) => {
  const id = c.req.param('id');
  const row = await c.env.DB.prepare(`SELECT * FROM tracks WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<TrackRow>();

  if (!row) {
    return c.json({ error: 'Track not found.' }, 404);
  }

  const parsedRange = parseRangeHeader(c.req.header('Range'), row.size_bytes);
  if (parsedRange === 'invalid') {
    return new Response('Range Not Satisfiable', {
      status: 416,
      headers: {
        'Content-Range': `bytes */${row.size_bytes}`,
      },
    });
  }

  const obj = parsedRange
    ? await c.env.MUSIC_BUCKET.get(row.r2_key, {
        range: { offset: parsedRange.offset, length: parsedRange.length },
      })
    : await c.env.MUSIC_BUCKET.get(row.r2_key);

  if (!obj) {
    return c.json({ error: 'Audio object missing from R2 storage.' }, 404);
  }

  const headers = new Headers({
    'Content-Type': row.mime_type || obj.httpMetadata?.contentType || 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=31536000, immutable',
    ETag: obj.httpEtag,
  });

  if (parsedRange) {
    headers.set('Content-Length', String(parsedRange.length));
    headers.set(
      'Content-Range',
      `bytes ${parsedRange.offset}-${parsedRange.end}/${row.size_bytes}`,
    );
    return new Response(obj.body, { status: 206, headers });
  }

  headers.set('Content-Length', String(obj.size));
  return new Response(obj.body, { status: 200, headers });
});

trackRoutes.post('/upload', async (c) => {
  const rawMeta = c.req.header('X-Track-Meta');
  if (!rawMeta) {
    return c.json({ error: 'Missing X-Track-Meta header.' }, 400);
  }

  let meta: UploadMetadata;
  try {
    meta = JSON.parse(decodeURIComponent(rawMeta)) as UploadMetadata;
  } catch {
    return c.json({ error: 'Invalid X-Track-Meta JSON.' }, 400);
  }

  if (!meta.sha256 || !c.req.raw.body) {
    return c.json({ error: 'Missing sha256 or audio body.' }, 400);
  }

  const existing = await c.env.DB.prepare(
    `SELECT * FROM tracks WHERE sha256 = ? AND deleted_at IS NULL`,
  )
    .bind(meta.sha256)
    .first<TrackRow>();

  if (existing) {
    return c.json({ track: mapTrackRow(existing), duplicate: true }, 200);
  }

  const id = crypto.randomUUID();
  const ext = sanitizeExt(meta.fileExt);
  const r2Key = `audio/${id}.${ext}`;

  await c.env.MUSIC_BUCKET.put(r2Key, c.req.raw.body, {
    httpMetadata: { contentType: meta.mimeType || 'audio/mpeg' },
  });

  const track = await insertTrackRecord(c.env.DB, id, r2Key, meta);
  return c.json({ track, duplicate: false }, 201);
});

trackRoutes.patch('/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(
    `SELECT * FROM tracks WHERE id = ? AND deleted_at IS NULL`,
  )
    .bind(id)
    .first<TrackRow>();

  if (!existing) {
    return c.json({ error: 'Track not found.' }, 404);
  }

  const body = await c.req.json<{
    title?: string;
    artist?: string;
    album?: string;
    albumArtist?: string | null;
    trackNumber?: number | null;
    discNumber?: number | null;
    year?: number | null;
  }>();

  const title = body.title !== undefined ? body.title.trim() : existing.title;
  if (!title) {
    return c.json({ error: 'Track title cannot be empty.' }, 400);
  }
  const artist = body.artist !== undefined ? body.artist.trim() || 'Unknown Artist' : existing.artist;
  const album = body.album !== undefined ? body.album.trim() || 'Unknown Album' : existing.album;
  const albumArtist =
    body.albumArtist !== undefined ? body.albumArtist?.trim() || null : existing.album_artist;
  const trackNumber = body.trackNumber !== undefined ? body.trackNumber : existing.track_number;
  const discNumber = body.discNumber !== undefined ? body.discNumber : existing.disc_number;
  const year = body.year !== undefined ? body.year : existing.year;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `UPDATE tracks
     SET title = ?, artist = ?, album = ?, album_artist = ?, track_number = ?, disc_number = ?, year = ?,
         version = version + 1, updated_at = ?
     WHERE id = ?`,
  )
    .bind(title, artist, album, albumArtist, trackNumber, discNumber, year, now, id)
    .run();

  const updated = await c.env.DB.prepare(`SELECT * FROM tracks WHERE id = ?`)
    .bind(id)
    .first<TrackRow>();
  return c.json({ track: updated ? mapTrackRow(updated) : null });
});

trackRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(
    `SELECT * FROM tracks WHERE id = ? AND deleted_at IS NULL`,
  )
    .bind(id)
    .first<TrackRow>();

  if (!existing) {
    return c.json({ error: 'Track not found.' }, 404);
  }

  const now = new Date().toISOString();
  await c.env.MUSIC_BUCKET.delete(existing.r2_key);

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE tracks SET deleted_at = ?, version = version + 1, updated_at = ? WHERE id = ?`,
    ).bind(now, now, id),
    c.env.DB.prepare(`DELETE FROM playlist_tracks WHERE track_id = ?`).bind(id),
  ]);

  if (existing.cover_key) {
    const refCount = await c.env.DB.prepare(
      `SELECT COUNT(*) as cnt FROM tracks WHERE cover_key = ? AND deleted_at IS NULL`,
    )
      .bind(existing.cover_key)
      .first<{ cnt: number }>();

    if ((refCount?.cnt ?? 0) === 0) {
      await c.env.MUSIC_BUCKET.delete(`covers/${existing.cover_key}`);
    }
  }

  return c.json({ deletedId: id });
});

// Worker-backed R2 Multipart Upload routes for files > 25 MB
export const uploadRoutes = new Hono<{ Bindings: WorkerEnv }>();

uploadRoutes.post('/init', async (c) => {
  const body = await c.req.json<{ sha256: string; fileExt: string; mimeType: string }>();
  if (!body.sha256) {
    return c.json({ error: 'sha256 is required.' }, 400);
  }

  const existing = await c.env.DB.prepare(
    `SELECT * FROM tracks WHERE sha256 = ? AND deleted_at IS NULL`,
  )
    .bind(body.sha256)
    .first<TrackRow>();

  if (existing) {
    return c.json({ duplicate: true, track: mapTrackRow(existing) });
  }

  const trackId = crypto.randomUUID();
  const r2Key = `audio/${trackId}.${sanitizeExt(body.fileExt)}`;
  const multipart = await c.env.MUSIC_BUCKET.createMultipartUpload(r2Key, {
    httpMetadata: { contentType: body.mimeType || 'audio/mpeg' },
  });

  return c.json({
    duplicate: false,
    uploadId: multipart.uploadId,
    trackId,
    r2Key,
  });
});

uploadRoutes.put('/:uploadId/part/:partNumber', async (c) => {
  const uploadId = c.req.param('uploadId');
  const partNumber = Number(c.req.param('partNumber'));
  const r2Key = c.req.query('r2Key');

  if (!r2Key || !Number.isInteger(partNumber) || partNumber < 1 || !c.req.raw.body) {
    return c.json({ error: 'Invalid multipart upload part parameters.' }, 400);
  }

  const multipart = c.env.MUSIC_BUCKET.resumeMultipartUpload(r2Key, uploadId);
  const uploadedPart = await multipart.uploadPart(partNumber, c.req.raw.body);
  return c.json({ partNumber: uploadedPart.partNumber, etag: uploadedPart.etag });
});

uploadRoutes.post('/:uploadId/complete', async (c) => {
  const uploadId = c.req.param('uploadId');
  const body = await c.req.json<{
    trackId: string;
    r2Key: string;
    parts: R2UploadedPart[];
    metadata: UploadMetadata;
  }>();

  if (!body.trackId || !body.r2Key || !Array.isArray(body.parts) || !body.metadata) {
    return c.json({ error: 'Missing multipart completion payload.' }, 400);
  }

  const multipart = c.env.MUSIC_BUCKET.resumeMultipartUpload(body.r2Key, uploadId);
  await multipart.complete(body.parts);
  const track = await insertTrackRecord(c.env.DB, body.trackId, body.r2Key, body.metadata);
  return c.json({ track }, 201);
});

uploadRoutes.delete('/:uploadId', async (c) => {
  const uploadId = c.req.param('uploadId');
  const r2Key = c.req.query('r2Key');
  if (!r2Key) {
    return c.json({ error: 'r2Key query parameter required.' }, 400);
  }
  const multipart = c.env.MUSIC_BUCKET.resumeMultipartUpload(r2Key, uploadId);
  await multipart.abort();
  return c.json({ aborted: true });
});
