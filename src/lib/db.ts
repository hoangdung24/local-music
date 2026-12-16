import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { LocalTrack, Playlist, RepeatMode } from '../shared/types.ts';

export interface PersistedPlayerState {
  key: 'current';
  queue: string[];
  originalQueue: string[];
  currentIndex: number;
  currentTime: number;
  volume: number;
  isMuted: boolean;
  repeatMode: RepeatMode;
  isShuffle: boolean;
}

interface MusicDBSchema extends DBSchema {
  tracks: {
    key: string;
    value: LocalTrack;
  };
  playlists: {
    key: string;
    value: Playlist;
  };
  meta: {
    key: string;
    value: { key: string; value: string | boolean | number | null };
  };
  playerState: {
    key: 'current';
    value: PersistedPlayerState;
  };
}

const DB_NAME = 'cloudpulse-music-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<MusicDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<MusicDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<MusicDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tracks')) {
          db.createObjectStore('tracks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('playlists')) {
          db.createObjectStore('playlists', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('playerState')) {
          db.createObjectStore('playerState', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getAllLocalTracks(): Promise<LocalTrack[]> {
  const db = await getDb();
  return db.getAll('tracks');
}

export async function putLocalTrack(track: LocalTrack): Promise<void> {
  const db = await getDb();
  await db.put('tracks', track);
}

export async function putLocalTracks(tracks: LocalTrack[]): Promise<void> {
  if (tracks.length === 0) return;
  const db = await getDb();
  const tx = db.transaction('tracks', 'readwrite');
  await Promise.all([...tracks.map((t) => tx.store.put(t)), tx.done]);
}

export async function deleteLocalTracks(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const tx = db.transaction('tracks', 'readwrite');
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
}

export async function getAllLocalPlaylists(): Promise<Playlist[]> {
  const db = await getDb();
  return db.getAll('playlists');
}

export async function replaceLocalPlaylists(playlists: Playlist[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('playlists', 'readwrite');
  await tx.store.clear();
  await Promise.all([...playlists.map((p) => tx.store.put(p)), tx.done]);
}

export async function putLocalPlaylist(playlist: Playlist): Promise<void> {
  const db = await getDb();
  await db.put('playlists', playlist);
}

export async function deleteLocalPlaylist(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('playlists', id);
}

export async function getMeta<T extends string | boolean | number | null>(
  key: string,
): Promise<T | null> {
  const db = await getDb();
  const entry = await db.get('meta', key);
  return entry ? (entry.value as T) : null;
}

export async function setMeta(
  key: string,
  value: string | boolean | number | null,
): Promise<void> {
  const db = await getDb();
  await db.put('meta', { key, value });
}

export async function getPlayerState(): Promise<PersistedPlayerState | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await getDb();
  return (await db.get('playerState', 'current')) ?? null;
}

export async function savePlayerState(state: PersistedPlayerState): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await getDb();
  await db.put('playerState', state);
}
