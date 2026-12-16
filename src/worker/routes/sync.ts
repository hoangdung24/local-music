import { Hono } from 'hono';
import type { WorkerEnv } from '../env.ts';
import type { Playlist, SyncManifest, Track } from '../../shared/types.ts';

export interface TrackRow {
  id: string;
  title: string;
  artist: string;
  album: string;
  album_artist: string | null;
  track_number: number | null;
  disc_number: number | null;
  year: number | null;
  duration_sec: number;
  mime_type: string;
  file_ext: string;
  size_bytes: number;
  sha256: string;
  r2_key: string;
  cover_key: string | null;
  version: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export function mapTrackRow(row: TrackRow): Track {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    albumArtist: row.album_artist,
    trackNumber: row.track_number,
    discNumber: row.disc_number,
    year: row.year,
    durationSec: row.duration_sec,
    mimeType: row.mime_type,
    fileExt: row.file_ext,
    sizeBytes: row.size_bytes,
    sha256: row.sha256,
    r2Key: row.r2_key,
    coverKey: row.cover_key,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface PlaylistRow {
  id: string;
  name: string;
  description: string | null;
  version: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

interface PlaylistTrackRow {
  playlist_id: string;
  track_id: string;
  position: number;
}

export const syncRoutes = new Hono<{ Bindings: WorkerEnv }>();

syncRoutes.get('/manifest', async (c) => {
  const [tracksRes, deletedTracksRes, playlistsRes, deletedPlaylistsRes, playlistTracksRes] =
    await Promise.all([
      c.env.DB.prepare(
        `SELECT * FROM tracks WHERE deleted_at IS NULL ORDER BY album ASC, disc_number ASC, track_number ASC, title ASC`,
      ).all<TrackRow>(),
      c.env.DB.prepare(`SELECT id FROM tracks WHERE deleted_at IS NOT NULL`).all<{ id: string }>(),
      c.env.DB.prepare(`SELECT * FROM playlists WHERE deleted_at IS NULL ORDER BY name ASC`).all<PlaylistRow>(),
      c.env.DB.prepare(`SELECT id FROM playlists WHERE deleted_at IS NOT NULL`).all<{ id: string }>(),
      c.env.DB.prepare(
        `SELECT playlist_id, track_id, position FROM playlist_tracks ORDER BY playlist_id ASC, position ASC`,
      ).all<PlaylistTrackRow>(),
    ]);

  const tracks = (tracksRes.results ?? []).map(mapTrackRow);
  const trackMap = new Map<string, string[]>();
  for (const pt of playlistTracksRes.results ?? []) {
    const arr = trackMap.get(pt.playlist_id) ?? [];
    arr.push(pt.track_id);
    trackMap.set(pt.playlist_id, arr);
  }

  const playlists: Playlist[] = (playlistsRes.results ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description ?? '',
    trackIds: trackMap.get(p.id) ?? [],
    version: p.version,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  }));

  const totalBytes = tracks.reduce((sum, t) => sum + t.sizeBytes, 0);

  const manifest: SyncManifest = {
    serverTime: new Date().toISOString(),
    tracks,
    deletedTrackIds: (deletedTracksRes.results ?? []).map((r) => r.id),
    playlists,
    deletedPlaylistIds: (deletedPlaylistsRes.results ?? []).map((r) => r.id),
    totalBytes,
  };

  return c.json(manifest);
});
