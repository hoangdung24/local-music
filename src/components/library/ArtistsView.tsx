import { ArrowLeft, Play, User } from 'lucide-react';
import type { LocalTrack } from '../../shared/types.ts';
import { formatCount } from '../../lib/format.ts';
import { usePlayerStore } from '../../stores/playerStore.ts';
import { TrackList } from './TrackList.tsx';

interface ArtistsViewProps {
  tracks: LocalTrack[];
  selectedArtist: string | null;
  onSelectArtist: (artist: string | null) => void;
}

export function ArtistsView({ tracks, selectedArtist, onSelectArtist }: ArtistsViewProps) {
  const playTrack = usePlayerStore((s) => s.playTrack);

  const artistMap = new Map<string, LocalTrack[]>();
  for (const t of tracks) {
    const list = artistMap.get(t.artist) ?? [];
    list.push(t);
    artistMap.set(t.artist, list);
  }
  const artists = [...artistMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  if (selectedArtist) {
    const artistTracks = artistMap.get(selectedArtist) ?? [];
    const ids = artistTracks.map((t) => t.id);
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => onSelectArtist(null)}
          className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>All Artists</span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
          <div>
            <h2 className="text-2xl font-bold text-foreground">{selectedArtist}</h2>
            <p className="text-sm text-muted-foreground">{formatCount(artistTracks.length, 'track')}</p>
          </div>
          {ids.length > 0 && (
            <button
              type="button"
              onClick={() => playTrack(ids[0], ids)}
              className="cp-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-on-accent hover:opacity-90"
            >
              <Play size={18} strokeWidth={2} fill="currentColor" aria-hidden="true" />
              <span>Play Artist</span>
            </button>
          )}
        </div>

        <TrackList tracks={artistTracks} />
      </div>
    );
  }

  if (artists.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <h2 className="text-lg font-semibold text-foreground">No Artists Yet</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Upload or sync tracks to browse by artist.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {artists.map(([name, list]) => {
        const synced = list.filter((t) => t.offlineStatus === 'synced').length;
        return (
          <button
            key={name}
            type="button"
            onClick={() => onSelectArtist(name)}
            className="cp-transition flex items-center gap-3.5 rounded-2xl border border-border bg-card p-4 text-left hover:border-secondary hover:bg-primary/50"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-foreground"
            >
              <User size={20} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{name}</p>
              <p className="text-xs text-muted-foreground">
                {formatCount(list.length, 'track')} · {synced} offline
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
