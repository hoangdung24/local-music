import type { LocalTrack } from '../shared/types.ts';
import { getAudioBlob, resolveCoverUrl } from './audioCache.ts';
import { registerAudioSeekHandler, usePlayerStore } from '../stores/playerStore.ts';

class AudioEngine {
  private audio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private loadedTrackId: string | null = null;
  private trackLookup: (id: string) => LocalTrack | undefined = () => undefined;
  private onOfflineSkip: (trackTitle: string) => void = () => {};
  private initialized = false;

  init(
    trackLookup: (id: string) => LocalTrack | undefined,
    onOfflineSkip: (trackTitle: string) => void,
  ): void {
    this.trackLookup = trackLookup;
    this.onOfflineSkip = onOfflineSkip;
    if (this.initialized || typeof Audio === 'undefined') return;
    this.initialized = true;

    const audio = new Audio();
    audio.preload = 'auto';
    audio.setAttribute('playsinline', 'true');
    this.audio = audio;

    registerAudioSeekHandler((sec) => {
      if (this.audio && Number.isFinite(sec)) {
        this.audio.currentTime = sec;
      }
    });

    audio.addEventListener('timeupdate', () => {
      usePlayerStore.getState().setProgress(audio.currentTime, audio.duration);
      this.syncMediaSessionPosition();
    });

    audio.addEventListener('loadedmetadata', () => {
      usePlayerStore.getState().setProgress(audio.currentTime, audio.duration);
      this.syncMediaSessionPosition();
    });

    audio.addEventListener('waiting', () => {
      usePlayerStore.getState().setBuffering(true);
    });

    audio.addEventListener('canplay', () => {
      usePlayerStore.getState().setBuffering(false);
    });

    audio.addEventListener('ended', () => {
      usePlayerStore.getState().next(true);
    });

    audio.addEventListener('error', () => {
      usePlayerStore.getState().setBuffering(false);
      usePlayerStore.getState().setPlaying(false);
    });

    this.setupMediaSessionHandlers();

    usePlayerStore.subscribe((state, prev) => {
      const currentId = state.queue[state.currentIndex] ?? null;
      const prevId = prev.queue[prev.currentIndex] ?? null;

      if (this.audio) {
        this.audio.volume = state.isMuted ? 0 : state.volume;
      }

      if (currentId !== prevId) {
        void this.loadAndPlay(currentId, state.isPlaying);
      } else if (state.isPlaying !== prev.isPlaying) {
        void this.syncPlayState(state.isPlaying);
      }
    });
  }

  private revokeObjectUrl(): void {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }

  private async loadAndPlay(trackId: string | null, shouldPlay: boolean): Promise<void> {
    if (!this.audio) return;
    if (!trackId) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.revokeObjectUrl();
      this.loadedTrackId = null;
      usePlayerStore.getState().setSourceMode(null);
      return;
    }

    const track = this.trackLookup(trackId);
    this.loadedTrackId = trackId;
    usePlayerStore.getState().setBuffering(true);

    const cachedBlob = await getAudioBlob(trackId);
    if (this.loadedTrackId !== trackId) return; // Superseded by another selection

    this.revokeObjectUrl();

    if (cachedBlob) {
      const blobUrl = URL.createObjectURL(cachedBlob);
      this.activeObjectUrl = blobUrl;
      this.audio.src = blobUrl;
      usePlayerStore.getState().setSourceMode('offline');
    } else if (typeof navigator !== 'undefined' && navigator.onLine) {
      this.audio.src = `/api/tracks/${trackId}/audio`;
      usePlayerStore.getState().setSourceMode('stream');
    } else {
      usePlayerStore.getState().setBuffering(false);
      usePlayerStore.getState().setSourceMode(null);
      this.onOfflineSkip(track?.title ?? 'Track');
      const state = usePlayerStore.getState();
      const hasOtherOffline = state.queue.some(
        (id, idx) => idx !== state.currentIndex && this.trackLookup(id)?.offlineStatus === 'synced',
      );
      if (hasOtherOffline) {
        state.next(false);
      } else {
        state.setPlaying(false);
      }
      return;
    }

    if (track) {
      void this.updateMediaSessionMetadata(track);
    }

    if (shouldPlay) {
      try {
        await this.audio.play();
      } catch {
        usePlayerStore.getState().setPlaying(false);
      }
    }
    usePlayerStore.getState().setBuffering(false);
  }

  private async syncPlayState(shouldPlay: boolean): Promise<void> {
    if (!this.audio) return;
    if (shouldPlay) {
      const currentId = usePlayerStore.getState().queue[usePlayerStore.getState().currentIndex];
      if (!this.audio.src && currentId) {
        await this.loadAndPlay(currentId, true);
        return;
      }
      try {
        await this.audio.play();
      } catch {
        usePlayerStore.getState().setPlaying(false);
      }
    } else {
      this.audio.pause();
    }
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = shouldPlay ? 'playing' : 'paused';
    }
  }

  private async updateMediaSessionMetadata(track: LocalTrack): Promise<void> {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const coverUrl = await resolveCoverUrl(track.coverKey);
    const artwork: MediaImage[] = coverUrl
      ? [{ src: coverUrl, sizes: '512x512', type: 'image/jpeg' }]
      : [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }];

    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork,
    });
  }

  private syncMediaSessionPosition(): void {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      !navigator.mediaSession.setPositionState ||
      !this.audio
    ) {
      return;
    }
    const duration = this.audio.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: this.audio.playbackRate || 1,
        position: Math.min(this.audio.currentTime, duration),
      });
    } catch {
      // Safari can throw transiently while metadata is loading
    }
  }

  private setupMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeHandle = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on this browser
      }
    };

    safeHandle('play', () => usePlayerStore.getState().setPlaying(true));
    safeHandle('pause', () => usePlayerStore.getState().setPlaying(false));
    safeHandle('previoustrack', () => usePlayerStore.getState().previous());
    safeHandle('nexttrack', () => usePlayerStore.getState().next(false));
    safeHandle('seekto', (details) => {
      if (details.seekTime !== undefined) {
        usePlayerStore.getState().seek(details.seekTime);
      }
    });
    safeHandle('seekbackward', (details) => {
      const offset = details.seekOffset ?? 10;
      usePlayerStore.getState().seek(usePlayerStore.getState().currentTime - offset);
    });
    safeHandle('seekforward', (details) => {
      const offset = details.seekOffset ?? 10;
      usePlayerStore.getState().seek(usePlayerStore.getState().currentTime + offset);
    });
    safeHandle('stop', () => usePlayerStore.getState().setPlaying(false));
  }
}

export const audioEngine = new AudioEngine();
