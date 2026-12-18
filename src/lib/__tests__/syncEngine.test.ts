import { describe, expect, it } from 'vitest';
import type { LocalTrack, SyncManifest, Track } from '../../shared/types.ts';
import { computeSyncDiff, computeSyncPercent, createProgressResponse } from '../syncEngine.ts';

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

describe('computeSyncPercent', () => {
  it('calculates percentage from bytesDownloaded even before the first large track completes', () => {
    expect(
      computeSyncPercent({
        phase: 'audio',
        completedCount: 0,
        totalCount: 1,
        bytesDownloaded: 226_600_000,
        totalBytes: 453_200_000,
        currentTrackTitle: 'Large Set',
        errors: [],
      }),
    ).toBe(50);
  });

  it('returns 5 for manifest, 100 for done, and falls back to track count when totalBytes is 0', () => {
    expect(
      computeSyncPercent({
        phase: 'manifest',
        completedCount: 0,
        totalCount: 0,
        bytesDownloaded: 0,
        totalBytes: 0,
        currentTrackTitle: null,
        errors: [],
      }),
    ).toBe(5);

    expect(
      computeSyncPercent({
        phase: 'done',
        completedCount: 1,
        totalCount: 1,
        bytesDownloaded: 100,
        totalBytes: 100,
        currentTrackTitle: null,
        errors: [],
      }),
    ).toBe(100);

    expect(
      computeSyncPercent({
        phase: 'audio',
        completedCount: 1,
        totalCount: 4,
        bytesDownloaded: 0,
        totalBytes: 0,
        currentTrackTitle: 'Track',
        errors: [],
      }),
    ).toBe(25);
  });
});

describe('createProgressResponse', () => {
  it('reports incremental byte counts as chunks stream and preserves body and headers', async () => {
    const chunk1 = new Uint8Array([1, 2, 3, 4]);
    const chunk2 = new Uint8Array([5, 6, 7, 8, 9, 10]);
    const sourceStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk1);
        controller.enqueue(chunk2);
        controller.close();
      },
    });
    const rawRes = new Response(sourceStream, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': '10',
      },
    });

    const loadedHistory: number[] = [];
    const wrapped = createProgressResponse(rawRes, 'audio/ogg', (loaded) => {
      loadedHistory.push(loaded);
    });

    expect(wrapped.headers.get('Content-Type')).toBe('audio/mpeg');
    expect(wrapped.headers.get('Content-Length')).toBe('10');

    const buf = new Uint8Array(await wrapped.arrayBuffer());
    expect(Array.from(buf)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(loadedHistory).toEqual([4, 10]);
  });
});
