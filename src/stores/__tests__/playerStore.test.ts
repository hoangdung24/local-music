import { beforeEach, describe, expect, it } from 'vitest';
import { usePlayerStore } from '../playerStore.ts';

describe('playerStore', () => {
  beforeEach(() => {
    usePlayerStore.setState({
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
    });
  });

  it('plays a track within a context queue and advances with next/previous', () => {
    const store = usePlayerStore.getState();
    store.playTrack('b', ['a', 'b', 'c']);

    expect(usePlayerStore.getState().queue).toEqual(['a', 'b', 'c']);
    expect(usePlayerStore.getState().currentIndex).toBe(1);
    expect(usePlayerStore.getState().isPlaying).toBe(true);

    usePlayerStore.getState().next(false);
    expect(usePlayerStore.getState().currentIndex).toBe(2);

    // At currentTime <= 3s, previous goes to previous track
    usePlayerStore.getState().setProgress(2, 180);
    usePlayerStore.getState().previous();
    expect(usePlayerStore.getState().currentIndex).toBe(1);

    // At currentTime > 3s, previous restarts current track
    usePlayerStore.getState().setProgress(12, 180);
    usePlayerStore.getState().previous();
    expect(usePlayerStore.getState().currentIndex).toBe(1);
    expect(usePlayerStore.getState().currentTime).toBe(0);
  });

  it('cycles repeat modes and respects repeat one on track end', () => {
    const store = usePlayerStore.getState();
    store.playTrack('a', ['a', 'b']);

    store.cycleRepeat(); // off -> all
    expect(usePlayerStore.getState().repeatMode).toBe('all');
    store.cycleRepeat(); // all -> one
    expect(usePlayerStore.getState().repeatMode).toBe('one');

    usePlayerStore.getState().setProgress(150, 150);
    usePlayerStore.getState().next(true);
    expect(usePlayerStore.getState().currentIndex).toBe(0);
    expect(usePlayerStore.getState().currentTime).toBe(0);
  });

  it('shuffles keeping active track at index 0 and supports moveQueueItem', () => {
    const store = usePlayerStore.getState();
    store.playTrack('b', ['a', 'b', 'c', 'd']);
    store.toggleShuffle();

    const shuffledState = usePlayerStore.getState();
    expect(shuffledState.isShuffle).toBe(true);
    expect(shuffledState.queue[0]).toBe('b');
    expect(shuffledState.queue).toHaveLength(4);

    shuffledState.moveQueueItem(2, 1);
    expect(usePlayerStore.getState().queue).toHaveLength(4);
  });
});
