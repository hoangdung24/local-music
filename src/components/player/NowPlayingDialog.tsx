import { useEffect, useRef } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { formatDuration } from '../../lib/format.ts';
import { useLibraryStore } from '../../stores/libraryStore.ts';
import { usePlayerStore } from '../../stores/playerStore.ts';
import { CoverArt } from '../common/CoverArt.tsx';

interface NowPlayingDialogProps {
  open: boolean;
  onClose: () => void;
}

export function NowPlayingDialog({ open, onClose }: NowPlayingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const currentTrackId = usePlayerStore((s) => s.queue[s.currentIndex] ?? null);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const sourceMode = usePlayerStore((s) => s.sourceMode);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const isShuffle = usePlayerStore((s) => s.isShuffle);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const seek = usePlayerStore((s) => s.seek);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);

  const track = useLibraryStore((s) =>
    currentTrackId ? s.tracks.find((t) => t.id === currentTrackId) : undefined,
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      closeBtnRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!track) return null;
  const max = duration > 0 ? duration : 100;

  return (
    <dialog
      ref={dialogRef}
      className="cp-dialog cp-dialog-wide"
      aria-labelledby="now-playing-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Now Playing
          </span>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close Now Playing"
            className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ChevronDown size={22} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center text-center">
          <CoverArt
            coverKey={track.coverKey}
            size={240}
            priority
            rounded="none"
            alt={`${track.album} cover art`}
          />

          <h2
            id="now-playing-title"
            className="mt-6 font-display text-2xl font-normal tracking-[0.02em] text-foreground text-balance"
          >
            {track.title}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {track.artist} — {track.album}
          </p>

          {sourceMode && (
            <span
              className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] ${
                sourceMode === 'offline'
                  ? 'bg-primary-soft text-on-primary'
                  : 'bg-champagne text-foreground'
              }`}
            >
              {sourceMode === 'offline' ? (
                <CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Radio size={14} strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {sourceMode === 'offline'
                  ? 'Playing from Device Cache'
                  : 'Streaming from Cloudflare R2'}
              </span>
            </span>
          )}

          <div className="mt-6 w-full space-y-2">
            <input
              type="range"
              min={0}
              max={max}
              step={0.5}
              value={Math.min(currentTime, max)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Seek playback position"
              className="h-2 w-full cursor-pointer accent-accent"
            />
            <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
              <span>{formatDuration(currentTime)}</span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Shuffle queue"
              aria-pressed={isShuffle}
              className={`cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full ${
                isShuffle
                  ? 'bg-oat text-foreground cp-swatch-ring-active'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <Shuffle size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={previous}
              aria-label="Previous track"
              className="cp-transition inline-flex h-12 w-12 items-center justify-center rounded-full text-foreground hover:bg-muted"
            >
              <SkipBack size={24} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className={`cp-transition inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-hover ${
                isPlaying ? 'cp-swatch-ring-active' : ''
              }`}
            >
              {isPlaying ? (
                <Pause size={26} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Play size={26} strokeWidth={2} className="ml-0.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => next(false)}
              aria-label="Next track"
              className="cp-transition inline-flex h-12 w-12 items-center justify-center rounded-full text-foreground hover:bg-muted"
            >
              <SkipForward size={24} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={cycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              className={`cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full ${
                repeatMode !== 'off'
                  ? 'bg-oat text-foreground cp-swatch-ring-active'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 size={20} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Repeat size={20} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
