import { useState } from 'react';
import {
  CheckCircle2,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration } from '../../lib/format.ts';
import { useLibraryStore } from '../../stores/libraryStore.ts';
import { usePlayerStore } from '../../stores/playerStore.ts';
import { CoverArt } from '../common/CoverArt.tsx';
import { NowPlayingDialog } from './NowPlayingDialog.tsx';
import { QueueDialog } from './QueueDialog.tsx';

function PlayerScrubber() {
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const seek = usePlayerStore((s) => s.seek);
  const max = duration > 0 ? duration : 100;

  return (
    <div className="flex w-full items-center gap-2.5">
      <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
        {formatDuration(currentTime)}
      </span>
      <input
        type="range"
        min={0}
        max={max}
        step={0.5}
        value={Math.min(currentTime, max)}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="Playback position"
        className="h-1.5 w-full cursor-pointer accent-accent"
      />
      <span className="w-10 text-xs text-muted-foreground tabular-nums">
        {formatDuration(duration)}
      </span>
    </div>
  );
}

export function PlayerBar() {
  const currentTrackId = usePlayerStore((s) => s.queue[s.currentIndex] ?? null);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const sourceMode = usePlayerStore((s) => s.sourceMode);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const isShuffle = usePlayerStore((s) => s.isShuffle);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);

  const track = useLibraryStore((s) =>
    currentTrackId ? s.tracks.find((t) => t.id === currentTrackId) : undefined,
  );

  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);

  if (!track) {
    return (
      <footer
        aria-label="Audio player"
        className="fixed inset-x-0 bottom-[calc(var(--mobile-nav-height)+env(safe-area-inset-bottom))] z-30 border-t border-border bg-card px-4 py-3 md:bottom-0 md:pl-[240px]"
      >
        <div className="mx-auto flex h-[56px] max-w-[1180px] items-center justify-between text-sm text-muted-foreground">
          <span>Select any synced or cloud track to start listening.</span>
        </div>
      </footer>
    );
  }

  return (
    <>
      <footer
        aria-label="Audio player"
        className="fixed inset-x-0 bottom-[calc(var(--mobile-nav-height)+env(safe-area-inset-bottom))] z-30 border-t border-border bg-card px-3 py-2 md:bottom-0 md:px-6 md:py-2.5 md:pl-[256px]"
      >
        <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-3">
          {/* Track identity */}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setNowPlayingOpen(true)}
              aria-label={`Open Now Playing for ${track.title}`}
              className="cp-transition flex min-w-0 items-center gap-3 rounded-[3px] p-1 text-left hover:bg-muted"
            >
              <CoverArt coverKey={track.coverKey} size={46} priority rounded="none" alt="" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{track.title}</p>
                <p className="truncate text-xs text-muted-foreground">{track.artist}</p>
              </div>
            </button>

            {sourceMode && (
              <span
                className={`hidden items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] sm:inline-flex ${
                  sourceMode === 'offline'
                    ? 'bg-primary-soft text-on-primary'
                    : 'bg-champagne text-foreground'
                }`}
              >
                {sourceMode === 'offline' ? (
                  <CheckCircle2 size={12} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Radio size={12} strokeWidth={2} aria-hidden="true" />
                )}
                <span>{sourceMode === 'offline' ? 'Offline' : 'Stream'}</span>
              </span>
            )}
          </div>

          {/* Primary transport + scrubber */}
          <div className="flex flex-col items-center gap-1 md:flex-1 md:max-w-md">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleShuffle}
                aria-label="Shuffle queue"
                aria-pressed={isShuffle}
                className={`cp-transition hidden h-11 w-11 items-center justify-center rounded-full sm:inline-flex ${
                  isShuffle
                    ? 'bg-oat text-foreground cp-swatch-ring-active'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <Shuffle size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={previous}
                aria-label="Previous track"
                className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
              >
                <SkipBack size={20} strokeWidth={1.75} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className={`cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-hover ${
                  isPlaying ? 'cp-swatch-ring-active' : ''
                }`}
              >
                {isPlaying ? (
                  <Pause size={20} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Play size={20} strokeWidth={2} className="ml-0.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => next(false)}
                aria-label="Next track"
                className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
              >
                <SkipForward size={20} strokeWidth={1.75} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={cycleRepeat}
                aria-label={`Repeat mode: ${repeatMode}`}
                className={`cp-transition hidden h-11 w-11 items-center justify-center rounded-full sm:inline-flex ${
                  repeatMode !== 'off'
                    ? 'bg-oat text-foreground cp-swatch-ring-active'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 size={18} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Repeat size={18} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="hidden w-full md:block">
              <PlayerScrubber />
            </div>
          </div>

          {/* Queue, volume, expand */}
          <div className="flex items-center justify-end gap-2 md:flex-1">
            <div className="hidden items-center gap-2 lg:flex">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX size={18} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Volume2 size={18} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Volume"
                className="h-1.5 w-24 cursor-pointer accent-accent"
              />
            </div>

            <button
              type="button"
              onClick={() => setQueueOpen(true)}
              aria-label="Open playback queue"
              className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ListMusic size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setNowPlayingOpen(true)}
              aria-label="Expand Now Playing"
              className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Maximize2 size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </footer>

      <NowPlayingDialog open={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} />
      <QueueDialog open={queueOpen} onClose={() => setQueueOpen(false)} />
    </>
  );
}
