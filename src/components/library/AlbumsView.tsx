import { ArrowLeft, CheckCircle2, Download, Play, Trash2 } from 'lucide-react';
import type { LocalTrack } from '../../shared/types.ts';
import { formatBytes, formatCount } from '../../lib/format.ts';
import { usePlayerStore } from '../../stores/playerStore.ts';
import { useSyncStore } from '../../stores/syncStore.ts';
import { CoverArt } from '../common/CoverArt.tsx';
import { TrackList } from './TrackList.tsx';

interface AlbumsViewProps {
  tracks: LocalTrack[];
  selectedAlbum: string | null;
  onSelectAlbum: (album: string | null) => void;
}

interface AlbumGroup {
  name: string;
  artist: string;
  coverKey: string | null;
  tracks: LocalTrack[];
  syncedCount: number;
  totalBytes: number;
}

export function AlbumsView({ tracks, selectedAlbum, onSelectAlbum }: AlbumsViewProps) {
  const playTrack = usePlayerStore((s) => s.playTrack);
  const isOnline = useSyncStore((s) => s.isOnline);
  const downloadTrackIds = useSyncStore((s) => s.downloadTrackIds);
  const evictTrackIds = useSyncStore((s) => s.evictTrackIds);

  const albumMap = new Map<string, AlbumGroup>();
  for (const t of tracks) {
    const existing = albumMap.get(t.album);
    if (existing) {
      existing.tracks.push(t);
      if (!existing.coverKey && t.coverKey) existing.coverKey = t.coverKey;
      if (t.offlineStatus === 'synced') existing.syncedCount++;
      existing.totalBytes += t.sizeBytes;
    } else {
      albumMap.set(t.album, {
        name: t.album,
        artist: t.albumArtist || t.artist,
        coverKey: t.coverKey,
        tracks: [t],
        syncedCount: t.offlineStatus === 'synced' ? 1 : 0,
        totalBytes: t.sizeBytes,
      });
    }
  }

  const albums = [...albumMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  if (selectedAlbum) {
    const album = albumMap.get(selectedAlbum);
    if (!album) {
      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => onSelectAlbum(null)}
            className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>All Albums</span>
          </button>
          <p className="text-sm text-muted-foreground">Album not found.</p>
        </div>
      );
    }

    const ids = album.tracks.map((t) => t.id);
    const unsyncedIds = album.tracks.filter((t) => t.offlineStatus !== 'synced').map((t) => t.id);
    const allSynced = unsyncedIds.length === 0;

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onSelectAlbum(null)}
          className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>All Albums</span>
        </button>

        <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-end">
          <CoverArt coverKey={album.coverKey} size={136} priority alt={`${album.name} cover`} className="rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="text-2xl font-bold text-foreground text-balance">{album.name}</h2>
            <p className="text-sm text-muted-foreground">
              {album.artist} · {formatCount(album.tracks.length, 'track')} ·{' '}
              <span className="tabular-nums">{formatBytes(album.totalBytes)}</span>
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => playTrack(ids[0], ids)}
                className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-on-accent hover:opacity-90"
              >
                <Play size={18} strokeWidth={2} fill="currentColor" aria-hidden="true" />
                <span>Play Album</span>
              </button>

              {allSynced ? (
                <button
                  type="button"
                  onClick={() => void evictTrackIds(ids)}
                  className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-muted px-4 py-2 text-sm font-medium text-foreground hover:bg-primary"
                >
                  <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Remove Local Downloads</span>
                </button>
              ) : (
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
            </div>
          </div>
        </div>

        <TrackList tracks={album.tracks} />
      </div>
    );
  }

  if (albums.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <h2 className="text-lg font-semibold text-foreground">No Albums Yet</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Albums appear automatically from your uploaded or synced track metadata.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {albums.map((album) => {
        const allSynced = album.syncedCount === album.tracks.length;
        return (
          <button
            key={album.name}
            type="button"
            onClick={() => onSelectAlbum(album.name)}
            className="cp-transition flex flex-col rounded-2xl border border-border bg-card p-3.5 text-left hover:border-secondary hover:bg-primary/50"
          >
            <CoverArt coverKey={album.coverKey} size={160} className="w-full aspect-square h-auto" alt="" />
            <p className="mt-3 w-full truncate text-sm font-semibold text-foreground">{album.name}</p>
            <p className="w-full truncate text-xs text-muted-foreground">{album.artist}</p>
            <div className="mt-2 flex w-full items-center justify-between text-[11px] text-muted-foreground">
              <span>{formatCount(album.tracks.length, 'track')}</span>
              {allSynced && (
                <span className="inline-flex items-center gap-1 text-accent">
                  <CheckCircle2 size={12} strokeWidth={2} aria-hidden="true" />
                  <span>Offline</span>
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
