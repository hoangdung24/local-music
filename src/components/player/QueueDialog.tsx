import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Trash2, X } from 'lucide-react';
import { formatDuration } from '../../lib/format.ts';
import { useLibraryStore } from '../../stores/libraryStore.ts';
import { usePlayerStore } from '../../stores/playerStore.ts';
import { CoverArt } from '../common/CoverArt.tsx';

interface QueueDialogProps {
  open: boolean;
  onClose: () => void;
}

export function QueueDialog({ open, onClose }: QueueDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const moveQueueItem = usePlayerStore((s) => s.moveQueueItem);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const clearQueue = usePlayerStore((s) => s.clearQueue);

  const tracks = useLibraryStore((s) => s.tracks);
  const trackMap = new Map(tracks.map((t) => [t.id, t]));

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

  return (
    <dialog
      ref={dialogRef}
      className="cp-dialog cp-dialog-wide"
      aria-labelledby="queue-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="flex max-h-[82dvh] flex-col">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2
            id="queue-dialog-title"
            className="text-[1.068rem] font-semibold tracking-[0.04em] text-foreground"
          >
            Playback Queue ({queue.length})
          </h2>
          <div className="flex items-center gap-2">
            {queue.length > 0 && (
              <button
                type="button"
                onClick={clearQueue}
                className="cp-transition min-h-[44px] rounded-[3px] border border-border-strong px-3 text-xs font-semibold uppercase tracking-[0.08em] text-foreground hover:border-secondary"
              >
                Clear Queue
              </button>
            )}
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close queue"
              className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {queue.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Queue is empty. Play a track to populate it.
            </p>
          ) : (
            <ul className="divide-y divide-border border-y border-border">
              {queue.map((id, idx) => {
                const track = trackMap.get(id);
                if (!track) return null;
                const isCurrent = idx === currentIndex;

                return (
                  <li
                    key={`${id}-${idx}`}
                    className={`flex items-center gap-2 border-l-2 px-3 py-2.5 ${
                      isCurrent
                        ? 'border-l-secondary bg-primary-soft'
                        : 'border-l-transparent hover:bg-surface-snow'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => playTrack(id, queue)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <CoverArt coverKey={track.coverKey} size={40} rounded="none" alt="" />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-sm ${
                            isCurrent ? 'font-semibold text-secondary' : 'font-medium text-foreground'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {track.artist} · <span className="tabular-nums">{formatDuration(track.durationSec)}</span>
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveQueueItem(idx, idx - 1)}
                        disabled={idx === 0}
                        aria-label={`Move ${track.title} up`}
                        className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-[3px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowUp size={16} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveQueueItem(idx, idx + 1)}
                        disabled={idx === queue.length - 1}
                        aria-label={`Move ${track.title} down`}
                        className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-[3px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowDown size={16} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromQueue(idx)}
                        aria-label={`Remove ${track.title} from queue`}
                        className="cp-transition inline-flex h-11 w-11 items-center justify-center rounded-[3px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  );
}
