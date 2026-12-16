import { create } from 'zustand';
import type { LocalTrack, Playlist } from '../shared/types.ts';
import { deleteAudio } from '../lib/audioCache.ts';
import {
  deleteLocalPlaylist,
  deleteLocalTracks,
  getAllLocalPlaylists,
  getAllLocalTracks,
  putLocalPlaylist,
  putLocalTrack,
} from '../lib/db.ts';
import { AuthRequiredError } from '../lib/syncEngine.ts';

export interface LibraryState {
  tracks: LocalTrack[];
  playlists: Playlist[];
  hydrated: boolean;

  initFromLocal: () => Promise<void>;
  refreshFromLocal: () => Promise<void>;
  getTrackById: (id: string) => LocalTrack | undefined;
  updateTrackMetadata: (
    id: string,
    patch: { title: string; artist: string; album: string; year: number | null; trackNumber: number | null },
  ) => Promise<void>;
  deleteRemoteTrack: (id: string) => Promise<void>;
  createPlaylist: (name: string, trackIds?: string[]) => Promise<Playlist>;
  updatePlaylist: (id: string, patch: { name?: string; trackIds?: string[] }) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
}

function sortTracks(tracks: LocalTrack[]): LocalTrack[] {
  return [...tracks].sort((a, b) => {
    const albumCmp = a.album.localeCompare(b.album);
    if (albumCmp !== 0) return albumCmp;
    const discCmp = (a.discNumber ?? 1) - (b.discNumber ?? 1);
    if (discCmp !== 0) return discCmp;
    const numCmp = (a.trackNumber ?? 9999) - (b.trackNumber ?? 9999);
    if (numCmp !== 0) return numCmp;
    return a.title.localeCompare(b.title);
  });
}

async function throwIfMutationAuthError(res: Response): Promise<void> {
  if (res.status === 401) {
    const data = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
    const scope = data.code === 'UPLOAD_KEY_REQUIRED' ? 'upload' : 'read';
    throw new AuthRequiredError(data.error || 'Authentication required.', scope);
  }
  if (res.status === 503) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(
      data.error || 'Uploads are disabled on the server. Configure UPLOAD_KEY in Cloudflare Worker secrets.',
    );
  }
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  tracks: [],
  playlists: [],
  hydrated: false,

  initFromLocal: async () => {
    const [tracks, playlists] = await Promise.all([
      getAllLocalTracks(),
      getAllLocalPlaylists(),
    ]);
    set({
      tracks: sortTracks(tracks),
      playlists: [...playlists].sort((a, b) => a.name.localeCompare(b.name)),
      hydrated: true,
    });
  },

  refreshFromLocal: async () => {
    const [tracks, playlists] = await Promise.all([
      getAllLocalTracks(),
      getAllLocalPlaylists(),
    ]);
    set({
      tracks: sortTracks(tracks),
      playlists: [...playlists].sort((a, b) => a.name.localeCompare(b.name)),
    });
  },

  getTrackById: (id) => get().tracks.find((t) => t.id === id),

  updateTrackMetadata: async (id, patch) => {
    const res = await fetch(`/api/tracks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    await throwIfMutationAuthError(res);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to update track metadata.');
    }
    const data = (await res.json()) as { track: LocalTrack };
    const existing = get().tracks.find((t) => t.id === id);
    const merged: LocalTrack = {
      ...data.track,
      offlineStatus: existing?.offlineStatus ?? 'remote',
      downloadedAt: existing?.downloadedAt,
      localSizeBytes: existing?.localSizeBytes,
    };
    await putLocalTrack(merged);
    await get().refreshFromLocal();
  },

  deleteRemoteTrack: async (id) => {
    const res = await fetch(`/api/tracks/${id}`, { method: 'DELETE' });
    await throwIfMutationAuthError(res);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to delete track from Cloudflare.');
    }
    await deleteAudio(id);
    await deleteLocalTracks([id]);
    await get().refreshFromLocal();
  },

  createPlaylist: async (name, trackIds = []) => {
    const res = await fetch('/api/playlists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, trackIds }),
    });
    await throwIfMutationAuthError(res);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to create playlist.');
    }
    const data = (await res.json()) as { playlist: Playlist };
    await putLocalPlaylist(data.playlist);
    await get().refreshFromLocal();
    return data.playlist;
  },

  updatePlaylist: async (id, patch) => {
    const res = await fetch(`/api/playlists/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    await throwIfMutationAuthError(res);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to update playlist.');
    }
    const data = (await res.json()) as { playlist: Playlist };
    await putLocalPlaylist(data.playlist);
    await get().refreshFromLocal();
  },

  deletePlaylist: async (id) => {
    const res = await fetch(`/api/playlists/${id}`, { method: 'DELETE' });
    await throwIfMutationAuthError(res);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to delete playlist.');
    }
    await deleteLocalPlaylist(id);
    await get().refreshFromLocal();
  },
}));
