import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useUrlState } from './hooks/useUrlState.ts';
import { audioEngine } from './lib/audioEngine.ts';
import { UPLOAD_UI_ENABLED } from './lib/features.ts';
import { useLibraryStore } from './stores/libraryStore.ts';
import { usePlayerStore } from './stores/playerStore.ts';
import { useSyncStore } from './stores/syncStore.ts';
import { AlbumsView } from './components/library/AlbumsView.tsx';
import { ArtistsView } from './components/library/ArtistsView.tsx';
import { PlaylistsView } from './components/library/PlaylistsView.tsx';
import { TrackList } from './components/library/TrackList.tsx';
import { AppShell } from './components/layout/AppShell.tsx';

const OfflineManagerView = lazy(() => import('./components/offline/OfflineManagerView.tsx'));
const UploadView = UPLOAD_UI_ENABLED ? lazy(() => import('./components/upload/UploadView.tsx')) : null;

function ViewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading view" className="space-y-4">
      <div className="h-32 rounded-2xl border border-border bg-card animate-pulse" />
      <div className="h-24 rounded-2xl border border-border bg-card animate-pulse" />
    </div>
  );
}

export function App() {
  const { urlState, navigate } = useUrlState();
  const tracks = useLibraryStore((s) => s.tracks);
  const hydrated = useLibraryStore((s) => s.hydrated);
  const initFromLocal = useLibraryStore((s) => s.initFromLocal);
  const initNetworkAndStorage = useSyncStore((s) => s.initNetworkAndStorage);
  const syncAll = useSyncStore((s) => s.syncAll);
  const pushToast = useSyncStore((s) => s.pushToast);

  useEffect(() => {
    void (async () => {
      await initFromLocal();
      await usePlayerStore.getState().hydrateFromDb();
      audioEngine.init(
        (id) => useLibraryStore.getState().getTrackById(id),
        (title) =>
          pushToast({
            kind: 'info',
            message: `Skipped "${title}" because it is not downloaded offline.`,
          }),
      );
      await initNetworkAndStorage();
    })();
  }, [initFromLocal, initNetworkAndStorage, pushToast]);

  // Support PWA shortcut `/?view=offline&action=sync`
  useEffect(() => {
    if (urlState.view === 'offline' && urlState.action === 'sync') {
      void syncAll('all');
      navigate({ view: 'offline', action: null }, true);
    }
  }, [urlState.view, urlState.action, syncAll, navigate]);

  const filteredTracks = useMemo(() => {
    const q = urlState.q.trim().toLowerCase();
    return tracks.filter((t) => {
      if (urlState.offlineOnly && t.offlineStatus !== 'synced') return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
      );
    });
  }, [tracks, urlState.q, urlState.offlineOnly]);

  const headingTitle =
    urlState.view === 'library'
      ? urlState.offlineOnly
        ? `Offline Songs (${filteredTracks.length})`
        : `Songs (${filteredTracks.length})`
      : urlState.view === 'albums'
        ? urlState.album || 'Albums'
        : urlState.view === 'artists'
          ? urlState.artist || 'Artists'
          : urlState.view === 'playlists'
            ? 'Playlists'
            : urlState.view === 'offline'
              ? 'Offline & Sync'
              : 'Upload Music';

  return (
    <AppShell urlState={urlState} onNavigate={navigate} headingTitle={headingTitle}>
      {!hydrated ? (
        <ViewSkeleton />
      ) : urlState.view === 'library' ? (
        <TrackList
          tracks={filteredTracks}
          onSyncNow={() => void syncAll('all')}
          onNavigateUpload={UPLOAD_UI_ENABLED ? () => navigate({ view: 'upload' }) : undefined}
        />
      ) : urlState.view === 'albums' ? (
        <AlbumsView
          tracks={filteredTracks}
          selectedAlbum={urlState.album}
          onSelectAlbum={(album) => navigate({ album })}
        />
      ) : urlState.view === 'artists' ? (
        <ArtistsView
          tracks={filteredTracks}
          selectedArtist={urlState.artist}
          onSelectArtist={(artist) => navigate({ artist })}
        />
      ) : urlState.view === 'playlists' ? (
        <PlaylistsView
          tracks={tracks}
          selectedPlaylistId={urlState.playlistId}
          onSelectPlaylist={(playlistId) => navigate({ playlistId })}
        />
      ) : urlState.view === 'offline' ? (
        <Suspense fallback={<ViewSkeleton />}>
          <OfflineManagerView />
        </Suspense>
      ) : UploadView ? (
        <Suspense fallback={<ViewSkeleton />}>
          <UploadView />
        </Suspense>
      ) : (
        <TrackList
          tracks={filteredTracks}
          onSyncNow={() => void syncAll('all')}
        />
      )}
    </AppShell>
  );
}

export default App;
