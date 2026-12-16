import { Hono, type MiddlewareHandler } from 'hono';
import type { WorkerEnv } from './env.ts';

export const SESSION_COOKIE_NAME = 'cp_session';
export const UPLOAD_SESSION_COOKIE_NAME = 'cp_upload_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const viewA = new Uint8Array(hashA);
  const viewB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < viewA.length; i++) {
    diff |= viewA[i] ^ viewB[i];
  }
  return diff === 0;
}

export async function signSessionToken(
  secret: string,
  expiresAtSec: number,
  scope?: string,
): Promise<string> {
  const payload = scope ? `${scope}:${expiresAtSec}` : `${expiresAtSec}`;
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string,
  expectedScope?: string,
): Promise<boolean> {
  if (!token) return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const payload = token.slice(0, dotIdx);
  const sigPart = token.slice(dotIdx + 1);

  let expStr = payload;
  if (expectedScope) {
    const prefix = `${expectedScope}:`;
    if (!payload.startsWith(prefix)) return false;
    expStr = payload.slice(prefix.length);
  } else if (payload.includes(':')) {
    return false;
  }

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) {
    return false;
  }
  try {
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(sigPart);
    return await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(payload),
    );
  } catch {
    return false;
  }
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    const k = pair.slice(0, eq).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(eq + 1).trim());
    }
  }
  return undefined;
}

function buildCookie(name: string, value: string, maxAgeSec: number, isHttps: boolean): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function getSessionSecret(env: WorkerEnv): string {
  return env.SESSION_SECRET || env.UPLOAD_KEY || env.APP_PASSPHRASE || 'dev-ephemeral-secret';
}

export function getUploadKey(env: WorkerEnv): string | undefined {
  const key = (env.UPLOAD_KEY || env.APP_PASSPHRASE)?.trim();
  return key ? key : undefined;
}

function extractHeaderUploadKey(req: Request): string | undefined {
  const direct = req.headers.get('X-Upload-Key')?.trim();
  if (direct) return direct;
  const auth = req.headers.get('Authorization');
  if (auth && /^Bearer\s+/i.test(auth)) {
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (token) return token;
  }
  return undefined;
}

export async function isUploadAuthorized(req: Request, env: WorkerEnv): Promise<boolean> {
  const uploadKey = getUploadKey(env);
  if (!uploadKey) return false;

  const headerKey = extractHeaderUploadKey(req);
  if (headerKey && (await constantTimeEqual(headerKey, uploadKey))) {
    return true;
  }

  const token = parseCookie(req.headers.get('Cookie') ?? undefined, UPLOAD_SESSION_COOKIE_NAME);
  return verifySessionToken(token, getSessionSecret(env), 'upload');
}

export const requireAuth: MiddlewareHandler<{ Bindings: WorkerEnv }> = async (c, next) => {
  const passphrase = c.env.APP_PASSPHRASE;
  if (!passphrase) {
    await next();
    return;
  }
  const token = parseCookie(c.req.header('Cookie'), SESSION_COOKIE_NAME);
  const valid = await verifySessionToken(token, getSessionSecret(c.env));
  if (valid || (await isUploadAuthorized(c.req.raw, c.env))) {
    await next();
    return;
  }
  return c.json({ error: 'Unauthorized. Please sign in with your passphrase.' }, 401);
};

export const requireUploadKey: MiddlewareHandler<{ Bindings: WorkerEnv }> = async (c, next) => {
  const uploadKey = getUploadKey(c.env);
  if (!uploadKey) {
    return c.json(
      {
        error: 'Uploads are disabled. Set UPLOAD_KEY via wrangler secret put UPLOAD_KEY.',
        code: 'UPLOAD_NOT_CONFIGURED',
      },
      503,
    );
  }

  const authorized = await isUploadAuthorized(c.req.raw, c.env);
  if (!authorized) {
    return c.json(
      {
        error: 'Owner upload key required. Enter your upload key to continue.',
        code: 'UPLOAD_KEY_REQUIRED',
      },
      401,
    );
  }

  await next();
};

export const authRoutes = new Hono<{ Bindings: WorkerEnv }>();

authRoutes.get('/me', async (c) => {
  const passphrase = c.env.APP_PASSPHRASE;
  const authRequired = Boolean(passphrase);
  const readToken = parseCookie(c.req.header('Cookie'), SESSION_COOKIE_NAME);
  const authenticated = authRequired
    ? await verifySessionToken(readToken, getSessionSecret(c.env))
    : true;

  const uploadConfigured = Boolean(getUploadKey(c.env));
  const uploadAuthorized = uploadConfigured
    ? await isUploadAuthorized(c.req.raw, c.env)
    : false;

  return c.json({
    authenticated,
    authRequired,
    uploadAuthorized,
    uploadConfigured,
  });
});

authRoutes.post('/login', async (c) => {
  const passphrase = c.env.APP_PASSPHRASE;
  const uploadConfigured = Boolean(getUploadKey(c.env));
  if (!passphrase) {
    const uploadAuthorized = uploadConfigured
      ? await isUploadAuthorized(c.req.raw, c.env)
      : false;
    return c.json({
      authenticated: true,
      authRequired: false,
      uploadAuthorized,
      uploadConfigured,
    });
  }

  let body: { passphrase?: string } = {};
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid request payload.' }, 400);
  }

  if (!body.passphrase || !(await constantTimeEqual(body.passphrase, passphrase))) {
    return c.json({ error: 'Incorrect passphrase. Check your Worker secret and try again.' }, 401);
  }

  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const token = await signSessionToken(getSessionSecret(c.env), exp);
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildCookie(SESSION_COOKIE_NAME, token, SESSION_TTL_SEC, isHttps));

  const uploadAuthorized = uploadConfigured
    ? await isUploadAuthorized(c.req.raw, c.env)
    : false;

  return c.json({
    authenticated: true,
    authRequired: true,
    uploadAuthorized,
    uploadConfigured,
  });
});

authRoutes.post('/logout', (c) => {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildCookie(SESSION_COOKIE_NAME, '', 0, isHttps));
  return c.json({ authenticated: false });
});

authRoutes.post('/upload-login', async (c) => {
  const uploadKey = getUploadKey(c.env);
  if (!uploadKey) {
    return c.json(
      {
        error: 'Uploads are disabled. Set UPLOAD_KEY via wrangler secret put UPLOAD_KEY.',
        code: 'UPLOAD_NOT_CONFIGURED',
      },
      503,
    );
  }

  let body: { key?: string } = {};
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid request payload.' }, 400);
  }

  if (!body.key || !(await constantTimeEqual(body.key, uploadKey))) {
    return c.json({ error: 'Incorrect owner upload key. Please check and try again.' }, 401);
  }

  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const token = await signSessionToken(getSessionSecret(c.env), exp, 'upload');
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildCookie(UPLOAD_SESSION_COOKIE_NAME, token, SESSION_TTL_SEC, isHttps));
  return c.json({ uploadAuthorized: true, uploadConfigured: true });
});

authRoutes.post('/upload-logout', (c) => {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildCookie(UPLOAD_SESSION_COOKIE_NAME, '', 0, isHttps));
  return c.json({ uploadAuthorized: false });
});
