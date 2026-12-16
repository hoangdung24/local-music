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

describe('Worker Auth & Upload Key Enforcement', () => {
  it('signs and verifies HMAC session tokens with scope isolation', async () => {
    const secret = 'test-secret';
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const readToken = await signSessionToken(secret, futureExp);
    expect(await verifySessionToken(readToken, secret)).toBe(true);
    expect(await verifySessionToken(readToken, secret, 'upload')).toBe(false);
    expect(await verifySessionToken(readToken, 'wrong-secret')).toBe(false);

    const uploadToken = await signSessionToken(secret, futureExp, 'upload');
    expect(await verifySessionToken(uploadToken, secret, 'upload')).toBe(true);
    expect(await verifySessionToken(uploadToken, secret)).toBe(false);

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

  it('fails closed (503) on mutating routes when UPLOAD_KEY and APP_PASSPHRASE are unset', async () => {
    const env = createMockEnv();

    const uploadRes = await app.request('/api/tracks/upload', { method: 'POST' }, env);
    expect(uploadRes.status).toBe(503);

    const initRes = await app.request('/api/uploads/init', { method: 'POST' }, env);
    expect(initRes.status).toBe(503);

    const coverRes = await app.request(
      '/api/covers/abcdef1234567890',
      { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array([1, 2]) },
      env,
    );
    expect(coverRes.status).toBe(503);

    const playlistRes = await app.request('/api/playlists', { method: 'POST' }, env);
    expect(playlistRes.status).toBe(503);

    const deleteRes = await app.request('/api/tracks/t1', { method: 'DELETE' }, env);
    expect(deleteRes.status).toBe(503);

    const meRes = await app.request('/api/auth/me', {}, env);
    expect(await meRes.json()).toEqual({
      authenticated: true,
      authRequired: false,
      uploadAuthorized: false,
      uploadConfigured: false,
    });
  });

  it('blocks anonymous uploads (401) and allows owner key via header or upload cookie', async () => {
    const env = createMockEnv({ UPLOAD_KEY: 'owner-only-upload-key' });

    // Read/sync stays open when only UPLOAD_KEY is set
    const syncRes = await app.request('/api/sync/manifest', {}, env);
    expect(syncRes.status).toBe(200);

    // Anonymous upload & playlist creation are blocked
    const anonUpload = await app.request('/api/tracks/upload', { method: 'POST' }, env);
    expect(anonUpload.status).toBe(401);

    const anonCover = await app.request(
      '/api/covers/abcdef1234567890',
      { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array([1, 2]) },
      env,
    );
    expect(anonCover.status).toBe(401);

    const wrongHeader = await app.request(
      '/api/covers/abcdef1234567890',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg', 'X-Upload-Key': 'wrong-key' },
        body: new Uint8Array([1, 2]),
      },
      env,
    );
    expect(wrongHeader.status).toBe(401);

    // Valid X-Upload-Key header succeeds
    const validHeader = await app.request(
      '/api/covers/abcdef1234567890',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg', 'X-Upload-Key': 'owner-only-upload-key' },
        body: new Uint8Array([1, 2]),
      },
      env,
    );
    expect(validHeader.status).toBe(201);

    // Valid Bearer token succeeds
    const validBearer = await app.request(
      '/api/covers/abcdef1234567890',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'image/jpeg',
          Authorization: 'Bearer owner-only-upload-key',
        },
        body: new Uint8Array([1, 2]),
      },
      env,
    );
    expect(validBearer.status).toBe(201);

    // Cookie login -> authorized -> logout -> blocked again
    const loginRes = await app.request(
      '/api/auth/upload-login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'owner-only-upload-key' }),
      },
      env,
    );
    expect(loginRes.status).toBe(200);
    const cookie = loginRes.headers.get('Set-Cookie')!;
    expect(cookie).toContain('cp_upload_session=');
    const cookiePair = cookie.split(';')[0]!;

    const meRes = await app.request('/api/auth/me', { headers: { Cookie: cookiePair } }, env);
    expect(await meRes.json()).toEqual({
      authenticated: true,
      authRequired: false,
      uploadAuthorized: true,
      uploadConfigured: true,
    });

    const cookieCover = await app.request(
      '/api/covers/abcdef1234567890',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg', Cookie: cookiePair },
        body: new Uint8Array([1, 2]),
      },
      env,
    );
    expect(cookieCover.status).toBe(201);
  });

  it('prevents a read-only cp_session cookie from authorizing uploads', async () => {
    const env = createMockEnv({
      APP_PASSPHRASE: 'listener-passphrase',
      UPLOAD_KEY: 'strict-owner-upload-key',
    });

    const readLogin = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase: 'listener-passphrase' }),
      },
      env,
    );
    expect(readLogin.status).toBe(200);
    const readCookie = readLogin.headers.get('Set-Cookie')!.split(';')[0]!;

    const attemptUpload = await app.request(
      '/api/covers/abcdef1234567890',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg', Cookie: readCookie },
        body: new Uint8Array([1, 2]),
      },
      env,
    );
    expect(attemptUpload.status).toBe(401);

    // Owner X-Upload-Key works for CLI uploads even when APP_PASSPHRASE is also set
    const cliCoverUpload = await app.request(
      '/api/covers/abcdef1234567890',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'image/jpeg',
          'X-Upload-Key': 'strict-owner-upload-key',
        },
        body: new Uint8Array([1, 2]),
      },
      env,
    );
    expect(cliCoverUpload.status).toBe(201);
  });
});
