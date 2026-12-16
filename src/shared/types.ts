export type OfflineStatus = 'remote' | 'queued' | 'downloading' | 'synced' | 'error';

export type RepeatMode = 'off' | 'all' | 'one';

export type AppView = 'library' | 'albums' | 'artists' | 'playlists' | 'offline' | 'upload';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArtist: string | null;
  trackNumber: number | null;
  discNumber: number | null;
  year: number | null;
  durationSec: number;
  mimeType: string;
  fileExt: string;
  sizeBytes: number;
  sha256: string;
  r2Key: string;
  coverKey: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface LocalTrack extends Track {
  offlineStatus: OfflineStatus;
  downloadedAt?: string;
  localSizeBytes?: number;
  lastError?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SyncManifest {
  serverTime: string;
  tracks: Track[];
  deletedTrackIds: string[];
  playlists: Playlist[];
  deletedPlaylistIds: string[];
  totalBytes: number;
}

export interface UploadMetadata {
  title: string;
  artist: string;
  album: string;
  albumArtist: string | null;
  trackNumber: number | null;
  discNumber: number | null;
  year: number | null;
  durationSec: number;
  mimeType: string;
  fileExt: string;
  sizeBytes: number;
  sha256: string;
  coverKey: string | null;
}

export interface AuthStatus {
  authenticated: boolean;
  authRequired: boolean;
  uploadAuthorized: boolean;
  uploadConfigured: boolean;
}

export interface MultipartInitResponse {
  duplicate?: boolean;
  track?: Track;
  uploadId?: string;
  trackId?: string;
  r2Key?: string;
}

export interface MultipartPartResult {
  partNumber: number;
  etag: string;
}
