import { memo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  Edit3,
  ListPlus,
  Loader2,
  MoreVertical,
  Play,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { LocalTrack, Playlist } from '../../shared/types.ts';
import { formatBytes, formatDuration, isIosSafari } from '../../lib/format.ts';
import { AuthRequiredError } from '../../lib/syncEngine.ts';
import { useLibraryStore } from '../../stores/libraryStore.ts';
import { usePlayerStore } from '../../stores/playerStore.ts';
import { useSyncStore } from '../../stores/syncStore.ts';
import { ConfirmDialog } from '../common/ConfirmDialog.tsx';
import { CoverArt } from '../common/CoverArt.tsx';

interface TrackRowProps {
  track: LocalTrack;
  isCurrent: boolean;
  isPlaying: boolean;
  isOnline: boolean;
  playlists: Playlist[];
  iosBrowser: boolean;
  onPlay: (trackId: string) => void;
  onDownload: (trackId: string) => void;
  onEvict: (trackId: string) => void;
  onPlayNext: (trackId: string) => void;
  onAddToQueue: (trackId: string) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onRequestEdit: (track: LocalTrack) => void;
  onRequestDelete: (track: LocalTrack) => void;
}

const TrackRow = memo(function TrackRow({
  track,
  isCurrent,
  isPlaying,
  isOnline,
  playlists,
  iosBrowser,
  onPlay,
  onDownload,
  onEvict,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onRequestEdit,
  onRequestDelete,
}: TrackRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const isSynced = track.offlineStatus === 'synced';
  const isDownloading = track.offlineStatus === 'downloading';
  const unplayableOffline = !isOnline && !isSynced;
  const iosOggWarning = iosBrowser && track.fileExt.toLowerCase() === 'ogg';

  return (
    <li
      className={`track-row-virtual cp-transition group relative flex items-center gap-3 rounded-xl border px-3 py-2 ${
        isCurrent
          ? 'border-secondary bg-primary/80'
          : 'border-transparent hover:border-border/60 hover:bg-card'
      } ${unplayableOffline ? 'opacity-55' : ''}`}
    >
      <button
        type="button"
        onClick={() => onPlay(track.id)}
        disabled={unplayableOffline}
        aria-label={`${isCurrent && isPlaying ? 'Playing' : 'Play'} ${track.title} by ${track.artist}`}
        className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-not-allowed"
      >
        <div className="relative shrink-0">
          <CoverArt coverKey={track.coverKey} size={44} alt="" />
          {isCurrent && (
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center rounded-lg bg-background/60 text-accent"
            >
              <Play size={18} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`truncate text-sm font-medium ${
                isCurrent ? 'text-accent' : 'text-foreground'
              }`}
            >
              {track.title}
            </span>
            {iosOggWarning && (
              <span className="shrink-0 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                OGG (iOS unsupported)
              </span>
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {track.artist} · {track.album}
          </p>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1.5">
        <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">
          {formatBytes(track.sizeBytes)}
        </span>
        <span className="w-11 text-right text-xs text-muted-foreground tabular-nums">
          {formatDuration(track.durationSec)}
        </span>

        {isDownloading ? (
          <span
            aria-label={`Downloading ${track.title}`}
            className="inline-flex h-11 w-11 items-center justify-center text-accent"
          >
            <Loader2 size={18} strokeWidth={1.75} className="animate-spin" aria-hidden="true" />
          </span>
        ) : isSynced ? (
          <button
            type="button"
            onClick={() => onEvict(track.id)}
            aria-label={`Downloaded offline. Remove local copy of ${track.title}`}
            title="Saved offline (click to remove local copy)"
            className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-xl text-accent hover:bg-muted"
          >
            <CheckCircle2 size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onDownload(track.id)}
            disabled={!isOnline}
            aria-label={`Download ${track.title} for offline playback`}
            title={isOnline ? 'Download offline' : 'Connect to download'}
            className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            {isOnline ? (
              <Download size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Cloud size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={`More actions for ${track.title}`}
            aria-expanded={menuOpen}
            className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <MoreVertical size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-12 z-40 w-56 rounded-xl border border-border bg-card p-1.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onPlayNext(track.id);
                  setMenuOpen(false);
                }}
                className="cp-transition flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-muted"
              >
                <ListPlus size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Play Next</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onAddToQueue(track.id);
                  setMenuOpen(false);
                }}
                className="cp-transition flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-muted"
              >
                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Add to Queue</span>
              </button>

              {playlists.length > 0 && (
                <div className="my-1 border-t border-border pt-1">
                  <p className="px-3 py-1 text-[11px] font-medium text-muted-foreground">
                    Add to Playlist
                  </p>
                  {playlists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onAddToPlaylist(pl.id, track.id);
                        setMenuOpen(false);
                      }}
                      className="cp-transition flex min-h-[38px] w-full items-center truncate rounded-lg px-3 py-1.5 text-left text-xs text-foreground hover:bg-muted"
                    >
                      {pl.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="my-1 border-t border-border pt-1">
                <button
                  type="button"
                  role="menuitem"
                  disabled={!isOnline}
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestEdit(track);
                  }}
                  className="cp-transition flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-muted disabled:opacity-40"
                >
                  <Edit3 size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Edit Metadata</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!isOnline}
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestDelete(track);
                  }}
                  className="cp-transition flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-destructive hover:bg-destructive/15 disabled:opacity-40"
                >
                  <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Delete From Repo</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </li>
  );
});

interface TrackListProps {
  tracks: LocalTrack[];
  emptyTitle?: string;
  emptySubtitle?: string;
  onNavigateUpload?: () => void;
  onSyncNow?: () => void;
}

export function TrackList({
  tracks,
  emptyTitle = 'No Tracks Found',
  emptySubtitle = 'Sync your Cloudflare repository to start listening offline.',
  onNavigateUpload,
  onSyncNow,
}: TrackListProps) {
  const currentTrackId = usePlayerStore((s) => s.queue[s.currentIndex] ?? null);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playNext = usePlayerStore((s) => s.playNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const playlists = useLibraryStore((s) => s.playlists);
  const updateTrackMetadata = useLibraryStore((s) => s.updateTrackMetadata);
  const deleteRemoteTrack = useLibraryStore((s) => s.deleteRemoteTrack);
  const updatePlaylist = useLibraryStore((s) => s.updatePlaylist);

  const isOnline = useSyncStore((s) => s.isOnline);
  const downloadTrackIds = useSyncStore((s) => s.downloadTrackIds);
  const evictTrackIds = useSyncStore((s) => s.evictTrackIds);
  const pushToast = useSyncStore((s) => s.pushToast);
  const openAuthDialog = useSyncStore((s) => s.openAuthDialog);

  const [editingTrack, setEditingTrack] = useState<LocalTrack | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editAlbum, setEditAlbum] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingTrack, setDeletingTrack] = useState<LocalTrack | null>(null);

  const iosBrowser = isIosSafari();
  const trackIds = tracks.map((t) => t.id);

  function openEdit(track: LocalTrack) {
    setEditingTrack(track);
    setEditTitle(track.title);
    setEditArtist(track.artist);
    setEditAlbum(track.album);
    setEditYear(track.year ? String(track.year) : '');
    setEditError(null);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingTrack) return;
    if (!editTitle.trim()) {
      setEditError('Track title is required.');
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await updateTrackMetadata(editingTrack.id, {
        title: editTitle.trim(),
        artist: editArtist.trim() || 'Unknown Artist',
        album: editAlbum.trim() || 'Unknown Album',
        year: editYear.trim() ? Number(editYear) : null,
        trackNumber: editingTrack.trackNumber,
      });
      setEditingTrack(null);
      pushToast({ kind: 'success', message: 'Saved track metadata.' });
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        openAuthDialog(err.scope);
      } else {
        setEditError(err instanceof Error ? err.message : 'Failed to save metadata.');
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTrack) return;
    const target = deletingTrack;
    setDeletingTrack(null);
    try {
      await deleteRemoteTrack(target.id);
      pushToast({ kind: 'info', message: `Deleted "${target.title}" from Cloudflare.` });
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        openAuthDialog(err.scope);
      } else {
        pushToast({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to delete track.',
        });
      }
    }
  }

  async function handleAddToPlaylist(playlistId: string, trackId: string) {
    const pl = playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    if (pl.trackIds.includes(trackId)) {
      pushToast({ kind: 'info', message: `Track is already in "${pl.name}".` });
      return;
    }
    try {
      await updatePlaylist(playlistId, { trackIds: [...pl.trackIds, trackId] });
      pushToast({ kind: 'success', message: `Added to "${pl.name}".` });
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        openAuthDialog(err.scope);
      } else {
        pushToast({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to update playlist.',
        });
      }
    }
  }

  if (tracks.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <h2 className="text-lg font-semibold text-foreground">{emptyTitle}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{emptySubtitle}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent hover:opacity-90"
            >
              <Download size={18} strokeWidth={2} aria-hidden="true" />
              <span>Sync Library</span>
            </button>
          )}
          {onNavigateUpload && (
            <button
              type="button"
              onClick={onNavigateUpload}
              className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-muted px-5 py-2.5 text-sm font-medium text-foreground hover:bg-primary"
            >
              <Upload size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Upload Music</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {editingTrack && (
        <form
          onSubmit={handleSaveEdit}
          className="rounded-2xl border border-secondary bg-card p-4 sm:p-5 space-y-4"
          noValidate
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Edit Track Info</h2>
            <button
              type="button"
              onClick={() => setEditingTrack(null)}
              className="cp-transition min-h-[36px] rounded-lg px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-track-title" className="block text-xs font-medium text-muted-foreground">
                Title
              </label>
              <input
                id="edit-track-title"
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                aria-invalid={editError ? 'true' : undefined}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-muted px-3 text-base text-foreground"
              />
            </div>
            <div>
              <label htmlFor="edit-track-artist" className="block text-xs font-medium text-muted-foreground">
                Artist
              </label>
              <input
                id="edit-track-artist"
                type="text"
                value={editArtist}
                onChange={(e) => setEditArtist(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-muted px-3 text-base text-foreground"
              />
            </div>
            <div>
              <label htmlFor="edit-track-album" className="block text-xs font-medium text-muted-foreground">
                Album
              </label>
              <input
                id="edit-track-album"
                type="text"
                value={editAlbum}
                onChange={(e) => setEditAlbum(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-muted px-3 text-base text-foreground"
              />
            </div>
            <div>
              <label htmlFor="edit-track-year" className="block text-xs font-medium text-muted-foreground">
                Year
              </label>
              <input
                id="edit-track-year"
                type="number"
                inputMode="numeric"
                value={editYear}
                onChange={(e) => setEditYear(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-muted px-3 text-base text-foreground"
              />
            </div>
          </div>
          {editError && (
            <p role="alert" className="text-sm text-destructive">
              {editError}
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingEdit}
              className="cp-transition min-h-[44px] rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-on-accent hover:opacity-90 disabled:opacity-60"
            >
              {savingEdit ? 'Saving…' : 'Save Track Info'}
            </button>
          </div>
        </form>
      )}

      <ul className="space-y-1">
        {tracks.map((track) => (
          <TrackRow
            key={track.id}
            track={track}
            isCurrent={track.id === currentTrackId}
            isPlaying={isPlaying}
            isOnline={isOnline}
            playlists={playlists}
            iosBrowser={iosBrowser}
            onPlay={(id) => playTrack(id, trackIds)}
            onDownload={(id) => void downloadTrackIds([id])}
            onEvict={(id) => void evictTrackIds([id])}
            onPlayNext={(id) => {
              playNext(id);
              pushToast({ kind: 'info', message: `Queued "${track.title}" next.` });
            }}
            onAddToQueue={(id) => {
              addToQueue(id);
              pushToast({ kind: 'info', message: `Added "${track.title}" to queue.` });
            }}
            onAddToPlaylist={(plId, tId) => void handleAddToPlaylist(plId, tId)}
            onRequestEdit={openEdit}
            onRequestDelete={setDeletingTrack}
          />
        ))}
      </ul>

      <ConfirmDialog
        open={Boolean(deletingTrack)}
        title="Delete Track From Cloudflare Repo?"
        description={
          deletingTrack
            ? `"${deletingTrack.title}" will be permanently removed from Cloudflare R2 and deleted from synced devices on their next sync.`
            : ''
        }
        confirmLabel="Delete From Repo"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingTrack(null)}
      />
    </div>
  );
}
