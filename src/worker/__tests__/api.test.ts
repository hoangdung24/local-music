import { describe, expect, it } from 'vitest';
import { signSessionToken, verifySessionToken } from '../auth.ts';
import { parseRangeHeader } from '../routes/tracks.ts';
import { app } from '../index.ts';
import type { WorkerEnv } from '../env.ts';

function createMockEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  const emptyAll = async () => ({ results: [], success: true, meta: {} });
  const mockDb = {
    prepare: () => ({
      bind: () => ({
        all: emptyAll,
        first: async () => null,
        run: async () => ({ success: true, meta: { changes: 0 } }),
      }),
      all: emptyAll,
      first: async () => null,
      run: async () => ({ success: true, meta: { changes: 0 } }),
    }),
    batch: async () => [],
  } as unknown as D1Database;

  const mockBucket = {
    get: async () => null,
    head: async () => null,
    put: async () => null,
    delete: async () => {},
  } as unknown as R2Bucket;

  const mockAssets = {
    fetch: async () => new Response('<html></html>', { status: 200 }),
  } as unknown as Fetcher;

  return {
    DB: mockDb,
    MUSIC_BUCKET: mockBucket,
    ASSETS: mockAssets,
    ...overrides,
  };
}

describe('parseRangeHeader', () => {
  it('parses standard, open-ended, and suffix byte ranges', () => {
    expect(parseRangeHeader('bytes=0-99', 1000)).toEqual({ offset: 0, length: 100, end: 99 });
    expect(parseRangeHeader('bytes=500-', 1000)).toEqual({ offset: 500, length: 500, end: 999 });
    expect(parseRangeHeader('bytes=-200', 1000)).toEqual({ offset: 800, length: 200, end: 999 });
  });

  it('rejects out-of-bounds or malformed ranges', () => {
    expect(parseRangeHeader('bytes=1000-1200', 1000)).toBe('invalid');
    expect(parseRangeHeader('bytes=500-100', 1000)).toBe('invalid');
    expect(parseRangeHeader('items=0-10', 1000)).toBe('invalid');
    expect(parseRangeHeader(undefined, 1000)).toBeNull();
  });
});

describe('Worker Auth & API', () => {
  it('signs and verifies HMAC session tokens', async () => {
    const secret = 'test-secret';
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const token = await signSessionToken(secret, futureExp);
    expect(await verifySessionToken(token, secret)).toBe(true);
    expect(await verifySessionToken(token, 'wrong-secret')).toBe(false);

    const expiredToken = await signSessionToken(secret, Math.floor(Date.now() / 1000) - 10);
    expect(await verifySessionToken(expiredToken, secret)).toBe(false);
  });

  it('enforces passphrase auth when APP_PASSPHRASE is configured', async () => {
    const env = createMockEnv({ APP_PASSPHRASE: 'my-secret-passphrase' });

    const unauthRes = await app.request('/api/sync/manifest', {}, env);
    expect(unauthRes.status).toBe(401);

    const badLogin = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase: 'wrong' }),
      },
      env,
    );
    expect(badLogin.status).toBe(401);

    const okLogin = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase: 'my-secret-passphrase' }),
      },
      env,
    );
    expect(okLogin.status).toBe(200);
    const cookie = okLogin.headers.get('Set-Cookie');
    expect(cookie).toContain('cp_session=');

    const cookiePair = cookie!.split(';')[0]!;
    const authRes = await app.request(
      '/api/sync/manifest',
      { headers: { Cookie: cookiePair } },
      env,
    );
    expect(authRes.status).toBe(200);
    const manifest = (await authRes.json()) as { tracks: unknown[]; totalBytes: number };
    expect(Array.isArray(manifest.tracks)).toBe(true);
    expect(manifest.totalBytes).toBe(0);
  });
});
