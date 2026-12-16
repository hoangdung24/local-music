import { describe, expect, it } from 'vitest';
import type { LocalTrack, SyncManifest, Track } from '../../shared/types.ts';
import { computeSyncDiff } from '../syncEngine.ts';

function makeTrack(id: string, overrides: Partial<Track> = {}): Track {
  return {
    id,
    title: `Track ${id}`,
    artist: 'Artist',
    album: 'Album',
    albumArtist: null,
    trackNumber: 1,
    discNumber: 1,
    year: 2026,
    durationSec: 180,
    mimeType: 'audio/mpeg',
    fileExt: 'mp3',
    sizeBytes: 5_000_000,
    sha256: `sha-${id}`,
    r2Key: `audio/${id}.mp3`,
    coverKey: null,
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('computeSyncDiff', () => {
  it('identifies new tracks, cover art, and tombstoned deletions', () => {
    const manifest: SyncManifest = {
      serverTime: '2026-01-02T00:00:00.000Z',
      tracks: [
        makeTrack('t1', { coverKey: 'cov1', sizeBytes: 1000 }),
        makeTrack('t2', { coverKey: 'cov1', sizeBytes: 2500 }),
      ],
      deletedTrackIds: ['t-old'],
      playlists: [],
      deletedPlaylistIds: [],
      totalBytes: 3500,
    };

    const localTracks: LocalTrack[] = [
      { ...makeTrack('t1', { coverKey: 'cov1', sizeBytes: 1000 }), offlineStatus: 'synced' },
      { ...makeTrack('t-old'), offlineStatus: 'synced' },
    ];

    const diff = computeSyncDiff(manifest, localTracks, new Set(['t1']), new Set());

    expect(diff.toDeleteIds).toEqual(['t-old']);
    expect(diff.toDownloadTrackIds).toEqual(['t2']);
    expect(diff.toDownloadCoverHashes).toEqual(['cov1']);
    expect(diff.totalDownloadBytes).toBe(2500);
  });

  it('self-heals tracks marked synced in IDB when missing from Cache API', () => {
    const manifest: SyncManifest = {
      serverTime: '2026-01-02T00:00:00.000Z',
      tracks: [makeTrack('t1', { sizeBytes: 4000 })],
      deletedTrackIds: [],
      playlists: [],
      deletedPlaylistIds: [],
      totalBytes: 4000,
    };

    const localTracks: LocalTrack[] = [
      { ...makeTrack('t1', { sizeBytes: 4000 }), offlineStatus: 'synced' },
    ];

    const diff = computeSyncDiff(manifest, localTracks, new Set(), new Set(), { mode: 'all' });
    expect(diff.toDownloadTrackIds).toEqual(['t1']);
    expect(diff.toUpsertTracks[0]?.offlineStatus).toBe('remote');
  });

  it('supports selective targetTrackIds without downloading unrelated tracks', () => {
    const manifest: SyncManifest = {
      serverTime: '2026-01-02T00:00:00.000Z',
      tracks: [makeTrack('t1', { sizeBytes: 1000 }), makeTrack('t2', { sizeBytes: 2000 })],
      deletedTrackIds: [],
      playlists: [],
      deletedPlaylistIds: [],
      totalBytes: 3000,
    };

    const diff = computeSyncDiff(manifest, [], new Set(), new Set(), {
      mode: 'tracks',
      targetTrackIds: ['t2'],
    });

    expect(diff.toDownloadTrackIds).toEqual(['t2']);
    expect(diff.totalDownloadBytes).toBe(2000);
  });
});
