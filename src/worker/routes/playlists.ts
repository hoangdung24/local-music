import { Hono } from 'hono';
import type { WorkerEnv } from '../env.ts';
import type { Playlist } from '../../shared/types.ts';

interface PlaylistRow {
  id: string;
  name: string;
  description: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export const playlistRoutes = new Hono<{ Bindings: WorkerEnv }>();

async function loadPlaylist(db: D1Database, id: string): Promise<Playlist | null> {
  const row = await db
    .prepare(`SELECT * FROM playlists WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<PlaylistRow>();
  if (!row) return null;

  const tracks = await db
    .prepare(`SELECT track_id FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC`)
    .bind(id)
    .all<{ track_id: string }>();

  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    trackIds: (tracks.results ?? []).map((t) => t.track_id),
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

playlistRoutes.get('/', async (c) => {
  const [playlistsRes, tracksRes] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM playlists WHERE deleted_at IS NULL ORDER BY name ASC`).all<PlaylistRow>(),
    c.env.DB.prepare(
      `SELECT playlist_id, track_id FROM playlist_tracks ORDER BY playlist_id ASC, position ASC`,
    ).all<{ playlist_id: string; track_id: string }>(),
  ]);

  const byPlaylist = new Map<string, string[]>();
  for (const r of tracksRes.results ?? []) {
    const arr = byPlaylist.get(r.playlist_id) ?? [];
    arr.push(r.track_id);
    byPlaylist.set(r.playlist_id, arr);
  }

  const playlists: Playlist[] = (playlistsRes.results ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description ?? '',
    trackIds: byPlaylist.get(p.id) ?? [],
    version: p.version,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  }));

  return c.json({ playlists });
});

playlistRoutes.post('/', async (c) => {
  const body = await c.req.json<{ name?: string; description?: string; trackIds?: string[] }>();
  const name = body.name?.trim();
  if (!name) {
    return c.json({ error: 'Playlist name is required.' }, 400);
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const description = body.description?.trim() ?? '';

  await c.env.DB.prepare(
    `INSERT INTO playlists (id, name, description, version, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)`,
  )
    .bind(id, name, description, now, now)
    .run();

  const trackIds = Array.isArray(body.trackIds) ? [...new Set(body.trackIds)] : [];
  if (trackIds.length > 0) {
    const stmts = trackIds.map((trackId, idx) =>
      c.env.DB.prepare(
        `INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)`,
      ).bind(id, trackId, idx, now),
    );
    await c.env.DB.batch(stmts);
  }

  const created = await loadPlaylist(c.env.DB, id);
  return c.json({ playlist: created }, 201);
});

playlistRoutes.patch('/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await loadPlaylist(c.env.DB, id);
  if (!existing) {
    return c.json({ error: 'Playlist not found.' }, 404);
  }

  const body = await c.req.json<{ name?: string; description?: string; trackIds?: string[] }>();
  const name = body.name !== undefined ? body.name.trim() : existing.name;
  if (!name) {
    return c.json({ error: 'Playlist name cannot be empty.' }, 400);
  }
  const description = body.description !== undefined ? body.description.trim() : existing.description;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `UPDATE playlists SET name = ?, description = ?, version = version + 1, updated_at = ? WHERE id = ?`,
  )
    .bind(name, description, now, id)
    .run();

  if (Array.isArray(body.trackIds)) {
    const uniqueIds = [...new Set(body.trackIds)];
    const stmts: D1PreparedStatement[] = [
      c.env.DB.prepare(`DELETE FROM playlist_tracks WHERE playlist_id = ?`).bind(id),
      ...uniqueIds.map((trackId, idx) =>
        c.env.DB.prepare(
          `INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)`,
        ).bind(id, trackId, idx, now),
      ),
    ];
    await c.env.DB.batch(stmts);
  }

  const updated = await loadPlaylist(c.env.DB, id);
  return c.json({ playlist: updated });
});

playlistRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const now = new Date().toISOString();
  const res = await c.env.DB.prepare(
    `UPDATE playlists SET deleted_at = ?, version = version + 1, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
  )
    .bind(now, now, id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return c.json({ error: 'Playlist not found.' }, 404);
  }
  await c.env.DB.prepare(`DELETE FROM playlist_tracks WHERE playlist_id = ?`).bind(id).run();
  return c.json({ deletedId: id });
});
