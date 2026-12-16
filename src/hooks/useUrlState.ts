import { useCallback, useEffect, useState } from 'react';
import type { AppView } from '../shared/types.ts';
import { UPLOAD_UI_ENABLED } from '../lib/features.ts';

export interface UrlState {
  view: AppView;
  q: string;
  offlineOnly: boolean;
  album: string | null;
  artist: string | null;
  playlistId: string | null;
  action: string | null;
}

const VALID_VIEWS = new Set<AppView>(
  UPLOAD_UI_ENABLED
    ? ['library', 'albums', 'artists', 'playlists', 'offline', 'upload']
    : ['library', 'albums', 'artists', 'playlists', 'offline'],
);

export function readUrlState(): UrlState {
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view') as AppView | null;
  const view: AppView = rawView && VALID_VIEWS.has(rawView) ? rawView : 'library';
  return {
    view,
    q: params.get('q') ?? '',
    offlineOnly: params.get('offline') === '1',
    album: params.get('album'),
    artist: params.get('artist'),
    playlistId: params.get('playlist'),
    action: params.get('action'),
  };
}

export function buildViewHref(next: Partial<UrlState>, base?: UrlState): string {
  const merged = { ...(base ?? readUrlState()), ...next };
  const params = new URLSearchParams();
  if (merged.view !== 'library') params.set('view', merged.view);
  if (merged.q) params.set('q', merged.q);
  if (merged.offlineOnly) params.set('offline', '1');
  if (merged.album) params.set('album', merged.album);
  if (merged.artist) params.set('artist', merged.artist);
  if (merged.playlistId) params.set('playlist', merged.playlistId);
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

const VIEW_TITLES: Record<AppView, string> = {
  library: 'Library — CloudPulse Music',
  albums: 'Albums — CloudPulse Music',
  artists: 'Artists — CloudPulse Music',
  playlists: 'Playlists — CloudPulse Music',
  offline: 'Offline & Sync — CloudPulse Music',
  upload: 'Upload Music — CloudPulse Music',
};

export function useUrlState() {
  const [state, setState] = useState<UrlState>(() => readUrlState());

  useEffect(() => {
    const onPopState = () => setState(readUrlState());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.title = VIEW_TITLES[state.view];
  }, [state.view]);

  const navigate = useCallback((patch: Partial<UrlState>, replace = false) => {
    setState((prev) => {
      const next: UrlState = {
        ...prev,
        ...patch,
        action: null,
      };
      const href = buildViewHref(next, next);
      if (replace) {
        window.history.replaceState(null, '', href);
      } else {
        window.history.pushState(null, '', href);
      }
      return next;
    });
  }, []);

  return { urlState: state, navigate };
}
