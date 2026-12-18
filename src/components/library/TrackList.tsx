import { memo, useEffect, useRef, useState, type FormEvent } from 'react';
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
import type { LocalTrack } from '../../shared/types.ts';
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
  iosBrowser: boolean;
  onPlay: (trackId: string) => void;
  onDownload: (trackId: string) => void;
  onEvict: (trackId: string) => void;
  onPlayNext: (trackId: string) => void;
  onAddToQueue: (trackId: string) => void;
  onRequestEdit: (track: LocalTrack) => void;
  onRequestDelete: (track: LocalTrack) => void;
}

const TrackRow = memo(function TrackRow({
  track,
  isCurrent,
  isPlaying,
  isOnline,
  iosBrowser,
  onPlay,
  onDownload,
  onEvict,
  onPlayNext,
  onAddToQueue,
  onRequestEdit,
  onRequestDelete,
}: TrackRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(e: PointerEvent) {
      if (
        e.target instanceof Node &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const isSynced = track.offlineStatus === 'synced';
  const isDownloading = track.offlineStatus === 'downloading';
  const unplayableOffline = !isOnline && !isSynced;
  const iosOggWarning = iosBrowser && track.fileExt.toLowerCase() === 'ogg';

  return (
    <li
      // content-visibility: auto applies paint containment, which clips the
      // absolutely-positioned actions menu. Disable it while the menu is open.
      style={menuOpen ? { contentVisibility: 'visible' } : undefined}
      className={`track-row-virtual cp-transition group relative flex items-center gap-3 border-l-2 px-3 py-2.5 ${
        isCurrent
          ? 'border-l-secondary bg-primary-soft'
          : 'border-l-transparent hover:bg-surface-snow'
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
          <CoverArt coverKey={track.coverKey} size={44} rounded="none" alt="" />
          {isCurrent && (
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center rounded-none bg-secondary/75 text-on-secondary"
            >
              <Play size={18} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`truncate text-sm ${
                isCurrent ? 'font-semibold text-secondary' : 'font-medium text-foreground'
              }`}
            >
              {track.title}
            </span>
            {iosOggWarning && (
              <span className="shrink-0 rounded-full bg-champagne px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-foreground">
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
            className="inline-flex h-11 w-11 items-center justify-center text-secondary"
          >
            <Loader2 size={18} strokeWidth={1.75} className="animate-spin" aria-hidden="true" />
          </span>
        ) : isSynced ? (
          <button
            type="button"
            onClick={() => onEvict(track.id)}
            aria-label={`Downloaded offline. Remove local copy of ${track.title}`}
            title="Saved offline (click to remove local copy)"
            className={`cp-transition inline-flex h-11 w-11 items-center justify-center rounded-[3px] hover:bg-oat ${
              isCurrent ? 'text-secondary' : 'text-promo'
            }`}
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
            className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-[3px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            {isOnline ? (
              <Download size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Cloud size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        )}

        <div ref={menuContainerRef} className="relative">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={`More actions for ${track.title}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-[3px] text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <MoreVertical size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-12 z-40 w-56 rounded-[3px] border border-border-strong bg-background p-1.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onPlayNext(track.id);
                  setMenuOpen(false);
                }}
                className="cp-transition flex min-h-[40px] w-full items-center gap-2.5 rounded-[2px] px-3 py-2 text-left text-sm text-foreground hover:bg-surface-snow"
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
                className="cp-transition flex min-h-[40px] w-full items-center gap-2.5 rounded-[2px] px-3 py-2 text-left text-sm text-foreground hover:bg-surface-snow"
              >
                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Add to Queue</span>
              </button>

              <div className="my-1 border-t border-border pt-1">
                <button
                  type="button"
                  role="menuitem"
                  disabled={!isOnline}
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestEdit(track);
                  }}
                  className="cp-transition flex min-h-[40px] w-full items-center gap-2.5 rounded-[2px] px-3 py-2 text-left text-sm text-foreground hover:bg-surface-snow disabled:opacity-40"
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
                  className="cp-transition flex min-h-[40px] w-full items-center gap-2.5 rounded-[2px] px-3 py-2 text-left text-sm text-destructive hover:bg-destructive/10 disabled:opacity-40"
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

  const updateTrackMetadata = useLibraryStore((s) => s.updateTrackMetadata);
  const deleteRemoteTrack = useLibraryStore((s) => s.deleteRemoteTrack);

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

  if (tracks.length === 0) {
    return (
      <div className="rounded-[3px] border border-border bg-card p-8 text-center">
        <h2 className="text-lg font-semibold tracking-[0.04em] text-foreground">{emptyTitle}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{emptySubtitle}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] bg-primary px-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-on-primary hover:bg-primary-hover"
            >
              <Download size={18} strokeWidth={2} aria-hidden="true" />
              <span>Sync Library</span>
            </button>
          )}
          {onNavigateUpload && (
            <button
              type="button"
              onClick={onNavigateUpload}
              className="cp-transition inline-flex h-12 items-center gap-2 rounded-[3px] border border-secondary bg-background px-5 text-xs font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary-soft"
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
    <div className="space-y-4">
      {editingTrack && (
        <form
          onSubmit={handleSaveEdit}
          className="space-y-4 rounded-[3px] border border-secondary bg-card p-5"
          noValidate
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold tracking-[0.04em] text-foreground">
              Edit Track Info
            </h2>
            <button
              type="button"
              onClick={() => setEditingTrack(null)}
              className="cp-transition min-h-[36px] rounded-[3px] px-3 text-xs font-medium text-secondary hover:underline"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-track-title"
                className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
              >
                Title
              </label>
              <input
                id="edit-track-title"
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                aria-invalid={editError ? 'true' : undefined}
                className="mt-1 h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow px-3.5 text-base text-foreground"
              />
            </div>
            <div>
              <label
                htmlFor="edit-track-artist"
                className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
              >
                Artist
              </label>
              <input
                id="edit-track-artist"
                type="text"
                value={editArtist}
                onChange={(e) => setEditArtist(e.target.value)}
                className="mt-1 h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow px-3.5 text-base text-foreground"
              />
            </div>
            <div>
              <label
                htmlFor="edit-track-album"
                className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
              >
                Album
              </label>
              <input
                id="edit-track-album"
                type="text"
                value={editAlbum}
                onChange={(e) => setEditAlbum(e.target.value)}
                className="mt-1 h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow px-3.5 text-base text-foreground"
              />
            </div>
            <div>
              <label
                htmlFor="edit-track-year"
                className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
              >
                Year
              </label>
              <input
                id="edit-track-year"
                type="number"
                inputMode="numeric"
                value={editYear}
                onChange={(e) => setEditYear(e.target.value)}
                className="mt-1 h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow px-3.5 text-base text-foreground"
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
              className="cp-transition h-12 rounded-[3px] bg-primary px-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {savingEdit ? 'Saving…' : 'Save Track Info'}
            </button>
          </div>
        </form>
      )}

      <ul className="divide-y divide-border border-y border-border bg-background">
        {tracks.map((track) => (
          <TrackRow
            key={track.id}
            track={track}
            isCurrent={track.id === currentTrackId}
            isPlaying={isPlaying}
            isOnline={isOnline}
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
