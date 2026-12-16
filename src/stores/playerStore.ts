import { create } from 'zustand';
import type { RepeatMode } from '../shared/types.ts';
import { getPlayerState, savePlayerState } from '../lib/db.ts';

export type AudioSourceMode = 'offline' | 'stream' | null;

export interface PlayerState {
  queue: string[];
  originalQueue: string[];
  currentIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  sourceMode: AudioSourceMode;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  repeatMode: RepeatMode;
  isShuffle: boolean;

  playTrack: (trackId: string, contextQueue?: string[]) => void;
  setPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  next: (fromEnded?: boolean) => void;
  previous: () => void;
  setProgress: (currentTime: number, duration?: number) => void;
  setBuffering: (buffering: boolean) => void;
  setSourceMode: (mode: AudioSourceMode) => void;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (trackId: string) => void;
  playNext: (trackId: string) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  hydrateFromDb: () => Promise<void>;
}

function fisherYatesShuffle(items: string[], keepFirstId?: string): string[] {
  const rest = keepFirstId ? items.filter((id) => id !== keepFirstId) : [...items];
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return keepFirstId ? [keepFirstId, ...rest] : rest;
}

let seekCallback: ((seconds: number) => void) | null = null;
export function registerAudioSeekHandler(fn: (seconds: number) => void): void {
  seekCallback = fn;
}

function persistSnapshot(state: PlayerState): void {
  void savePlayerState({
    key: 'current',
    queue: state.queue,
    originalQueue: state.originalQueue,
    currentIndex: state.currentIndex,
    currentTime: state.currentTime,
    volume: state.volume,
    isMuted: state.isMuted,
    repeatMode: state.repeatMode,
    isShuffle: state.isShuffle,
  });
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  queue: [],
  originalQueue: [],
  currentIndex: -1,
  isPlaying: false,
  isBuffering: false,
  sourceMode: null,
  currentTime: 0,
  duration: 0,
  volume: 0.9,
  isMuted: false,
  repeatMode: 'off',
  isShuffle: false,

  playTrack: (trackId, contextQueue) => {
    const state = get();
    const baseQueue = contextQueue && contextQueue.length > 0 ? [...contextQueue] : state.queue.length > 0 ? [...state.queue] : [trackId];
    const ensured = baseQueue.includes(trackId) ? baseQueue : [trackId, ...baseQueue];

    if (state.isShuffle) {
      const shuffled = fisherYatesShuffle(ensured, trackId);
      set({
        originalQueue: ensured,
        queue: shuffled,
        currentIndex: 0,
        isPlaying: true,
        currentTime: 0,
      });
    } else {
      set({
        originalQueue: ensured,
        queue: ensured,
        currentIndex: ensured.indexOf(trackId),
        isPlaying: true,
        currentTime: 0,
      });
    }
    persistSnapshot(get());
  },

  setPlaying: (playing) => set({ isPlaying: playing }),

  togglePlay: () => {
    const state = get();
    if (state.queue.length === 0 || state.currentIndex < 0) return;
    set({ isPlaying: !state.isPlaying });
  },

  next: (fromEnded = false) => {
    const state = get();
    if (state.queue.length === 0) return;

    if (fromEnded && state.repeatMode === 'one') {
      seekCallback?.(0);
      set({ currentTime: 0, isPlaying: true });
      return;
    }

    const nextIdx = state.currentIndex + 1;
    if (nextIdx < state.queue.length) {
      set({ currentIndex: nextIdx, currentTime: 0, isPlaying: true });
      persistSnapshot(get());
      return;
    }

    if (state.repeatMode === 'all') {
      set({ currentIndex: 0, currentTime: 0, isPlaying: true });
      persistSnapshot(get());
      return;
    }

    set({ isPlaying: false });
    persistSnapshot(get());
  },

  previous: () => {
    const state = get();
    if (state.queue.length === 0) return;
    if (state.currentTime > 3) {
      seekCallback?.(0);
      set({ currentTime: 0 });
      return;
    }
    const prevIdx = state.currentIndex - 1;
    if (prevIdx >= 0) {
      set({ currentIndex: prevIdx, currentTime: 0, isPlaying: true });
      persistSnapshot(get());
      return;
    }
    if (state.repeatMode === 'all') {
      set({ currentIndex: state.queue.length - 1, currentTime: 0, isPlaying: true });
      persistSnapshot(get());
      return;
    }
    seekCallback?.(0);
    set({ currentTime: 0 });
  },

  setProgress: (currentTime, duration) =>
    set((s) => ({
      currentTime,
      duration: duration !== undefined && Number.isFinite(duration) ? duration : s.duration,
    })),

  setBuffering: (isBuffering) => set({ isBuffering }),

  setSourceMode: (sourceMode) => set({ sourceMode }),

  seek: (seconds) => {
    const clamped = Math.max(0, seconds);
    seekCallback?.(clamped);
    set({ currentTime: clamped });
  },

  setVolume: (volume) => {
    const clamped = Math.min(1, Math.max(0, volume));
    set({ volume: clamped, isMuted: clamped === 0 ? true : false });
    persistSnapshot(get());
  },

  toggleMute: () => {
    set((s) => ({ isMuted: !s.isMuted }));
    persistSnapshot(get());
  },

  toggleShuffle: () => {
    const state = get();
    if (state.queue.length <= 1) {
      set({ isShuffle: !state.isShuffle });
      persistSnapshot(get());
      return;
    }
    const currentId = state.queue[state.currentIndex];
    if (!state.isShuffle) {
      const shuffled = fisherYatesShuffle(state.originalQueue, currentId);
      set({
        isShuffle: true,
        queue: shuffled,
        currentIndex: currentId ? shuffled.indexOf(currentId) : 0,
      });
    } else {
      const restored = [...state.originalQueue];
      set({
        isShuffle: false,
        queue: restored,
        currentIndex: currentId ? Math.max(0, restored.indexOf(currentId)) : 0,
      });
    }
    persistSnapshot(get());
  },

  cycleRepeat: () => {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const current = get().repeatMode;
    const nextMode = order[(order.indexOf(current) + 1) % order.length];
    set({ repeatMode: nextMode });
    persistSnapshot(get());
  },

  addToQueue: (trackId) => {
    const state = get();
    const nextQueue = [...state.queue, trackId];
    const nextOriginal = [...state.originalQueue, trackId];
    const nextIndex = state.currentIndex < 0 ? 0 : state.currentIndex;
    set({ queue: nextQueue, originalQueue: nextOriginal, currentIndex: nextIndex });
    persistSnapshot(get());
  },

  playNext: (trackId) => {
    const state = get();
    if (state.queue.length === 0 || state.currentIndex < 0) {
      set({ queue: [trackId], originalQueue: [trackId], currentIndex: 0 });
      persistSnapshot(get());
      return;
    }
    const insertAt = state.currentIndex + 1;
    const nextQueue = [...state.queue];
    nextQueue.splice(insertAt, 0, trackId);
    const nextOriginal = [...state.originalQueue, trackId];
    set({ queue: nextQueue, originalQueue: nextOriginal });
    persistSnapshot(get());
  },

  removeFromQueue: (index) => {
    const state = get();
    if (index < 0 || index >= state.queue.length) return;
    const nextQueue = [...state.queue];
    const [removedId] = nextQueue.splice(index, 1);
    const nextOriginal = state.originalQueue.filter((id) => id !== removedId || nextQueue.includes(id));

    let nextIndex = state.currentIndex;
    let nextPlaying = state.isPlaying;
    if (nextQueue.length === 0) {
      nextIndex = -1;
      nextPlaying = false;
    } else if (index < state.currentIndex) {
      nextIndex = state.currentIndex - 1;
    } else if (index === state.currentIndex) {
      nextIndex = Math.min(index, nextQueue.length - 1);
    }

    set({
      queue: nextQueue,
      originalQueue: nextOriginal,
      currentIndex: nextIndex,
      isPlaying: nextPlaying,
    });
    persistSnapshot(get());
  },

  moveQueueItem: (fromIndex, toIndex) => {
    const state = get();
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= state.queue.length ||
      toIndex >= state.queue.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const nextQueue = [...state.queue];
    const [moved] = nextQueue.splice(fromIndex, 1);
    nextQueue.splice(toIndex, 0, moved);

    let nextIndex = state.currentIndex;
    if (state.currentIndex === fromIndex) {
      nextIndex = toIndex;
    } else if (fromIndex < state.currentIndex && toIndex >= state.currentIndex) {
      nextIndex = state.currentIndex - 1;
    } else if (fromIndex > state.currentIndex && toIndex <= state.currentIndex) {
      nextIndex = state.currentIndex + 1;
    }

    set({
      queue: nextQueue,
      originalQueue: state.isShuffle ? state.originalQueue : nextQueue,
      currentIndex: nextIndex,
    });
    persistSnapshot(get());
  },

  clearQueue: () => {
    set({ queue: [], originalQueue: [], currentIndex: -1, isPlaying: false, currentTime: 0 });
    persistSnapshot(get());
  },

  hydrateFromDb: async () => {
    const saved = await getPlayerState();
    if (!saved) return;
    set({
      queue: saved.queue,
      originalQueue: saved.originalQueue,
      currentIndex: saved.currentIndex,
      currentTime: saved.currentTime,
      volume: saved.volume,
      isMuted: saved.isMuted,
      repeatMode: saved.repeatMode,
      isShuffle: saved.isShuffle,
      isPlaying: false,
    });
  },
}));
