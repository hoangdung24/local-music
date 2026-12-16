import { useState, type FormEvent } from 'react';
import { ArrowLeft, Download, ListMusic, Play, Plus, Trash2 } from 'lucide-react';
import type { LocalTrack } from '../../shared/types.ts';
import { formatCount } from '../../lib/format.ts';
import { AuthRequiredError } from '../../lib/syncEngine.ts';
import { useLibraryStore } from '../../stores/libraryStore.ts';
import { usePlayerStore } from '../../stores/playerStore.ts';
import { useSyncStore } from '../../stores/syncStore.ts';
import { ConfirmDialog } from '../common/ConfirmDialog.tsx';
import { TrackList } from './TrackList.tsx';

interface PlaylistsViewProps {
  tracks: LocalTrack[];
  selectedPlaylistId: string | null;
  onSelectPlaylist: (id: string | null) => void;
}

export function PlaylistsView({
  tracks,
  selectedPlaylistId,
  onSelectPlaylist,
}: PlaylistsViewProps) {
  const playlists = useLibraryStore((s) => s.playlists);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const isOnline = useSyncStore((s) => s.isOnline);
  const downloadTrackIds = useSyncStore((s) => s.downloadTrackIds);
  const pushToast = useSyncStore((s) => s.pushToast);
  const openAuthDialog = useSyncStore((s) => s.openAuthDialog);

  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const trackMap = new Map(tracks.map((t) => [t.id, t]));

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) {
      setNameError('Enter a playlist name.');
      return;
    }
    setCreating(true);
    setNameError(null);
    try {
      const created = await createPlaylist(newName.trim());
      setNewName('');
      onSelectPlaylist(created.id);
      pushToast({ kind: 'success', message: `Created playlist "${created.name}".` });
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        openAuthDialog(err.scope);
      } else {
        setNameError(err instanceof Error ? err.message : 'Failed to create playlist.');
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingId) return;
    const id = deletingId;
    setDeletingId(null);
    try {
      await deletePlaylist(id);
      if (selectedPlaylistId === id) onSelectPlaylist(null);
      pushToast({ kind: 'info', message: 'Playlist deleted.' });
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        openAuthDialog(err.scope);
      } else {
        pushToast({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to delete playlist.',
        });
      }
    }
  }

  if (selectedPlaylistId) {
    const playlist = playlists.find((p) => p.id === selectedPlaylistId);
    if (!playlist) {
      return (
        <button
          type="button"
          onClick={() => onSelectPlaylist(null)}
          className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>All Playlists</span>
        </button>
      );
    }

    const plTracks = playlist.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is LocalTrack => Boolean(t));
    const unsyncedIds = plTracks.filter((t) => t.offlineStatus !== 'synced').map((t) => t.id);

    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => onSelectPlaylist(null)}
          className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>All Playlists</span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
          <div>
            <h2 className="text-2xl font-bold text-foreground">{playlist.name}</h2>
            <p className="text-sm text-muted-foreground">{formatCount(plTracks.length, 'track')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {plTracks.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  playTrack(
                    plTracks[0].id,
                    plTracks.map((t) => t.id),
                  )
                }
                className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-on-accent hover:opacity-90"
              >
                <Play size={18} strokeWidth={2} fill="currentColor" aria-hidden="true" />
                <span>Play Playlist</span>
              </button>
            )}
            {unsyncedIds.length > 0 && (
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => void downloadTrackIds(unsyncedIds)}
                className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-muted px-4 py-2 text-sm font-medium text-foreground hover:bg-primary disabled:opacity-40"
              >
                <Download size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Download Offline ({unsyncedIds.length})</span>
              </button>
            )}
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => setDeletingId(playlist.id)}
              aria-label={`Delete playlist ${playlist.name}`}
              className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-destructive hover:bg-destructive/15 disabled:opacity-40"
            >
              <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        <TrackList
          tracks={plTracks}
          emptyTitle="Playlist Is Empty"
          emptySubtitle="Use the action menu on any track in your Library to add songs here."
        />

        <ConfirmDialog
          open={Boolean(deletingId)}
          title="Delete Playlist?"
          description="This removes the playlist from Cloudflare and synced devices. Your audio tracks remain in your library."
          confirmLabel="Delete Playlist"
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setDeletingId(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="rounded-2xl border border-border bg-card p-4 sm:p-5" noValidate>
        <label htmlFor="new-playlist-name" className="block text-sm font-medium text-foreground">
          Create Playlist
        </label>
        <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
          <input
            id="new-playlist-name"
            name="playlistName"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Late Night Focus…"
            disabled={!isOnline}
            aria-invalid={nameError ? 'true' : undefined}
            className="min-h-[44px] flex-1 rounded-xl border border-border bg-muted px-3.5 py-2 text-base text-foreground placeholder:text-muted-foreground disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!isOnline || creating}
            className="cp-transition inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-on-accent hover:opacity-90 disabled:opacity-50"
          >
            <Plus size={18} strokeWidth={2} aria-hidden="true" />
            <span>{creating ? 'Creating…' : 'Create Playlist'}</span>
          </button>
        </div>
        {nameError && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {nameError}
          </p>
        )}
      </form>

      {playlists.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center">
          <h2 className="text-lg font-semibold text-foreground">No Playlists Yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Create a playlist above to organize tracks for offline listening.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => onSelectPlaylist(pl.id)}
              className="cp-transition flex items-center gap-3.5 rounded-2xl border border-border bg-card p-4 text-left hover:border-secondary hover:bg-primary/50"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-accent"
              >
                <ListMusic size={22} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{pl.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatCount(pl.trackIds.length, 'track')}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
