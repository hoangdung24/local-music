import { Hono, type MiddlewareHandler } from 'hono';
import type { WorkerEnv } from './env.ts';

export const SESSION_COOKIE_NAME = 'cp_session';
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

export async function signSessionToken(secret: string, expiresAtSec: number): Promise<string> {
  const payload = `${expiresAtSec}`;
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySessionToken(token: string | undefined, secret: string): Promise<boolean> {
  if (!token) return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const payload = token.slice(0, dotIdx);
  const sigPart = token.slice(dotIdx + 1);
  const exp = Number(payload);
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

function buildSessionCookie(value: string, maxAgeSec: number, isHttps: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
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
  return env.SESSION_SECRET || env.APP_PASSPHRASE || 'dev-ephemeral-secret';
}

export const requireAuth: MiddlewareHandler<{ Bindings: WorkerEnv }> = async (c, next) => {
  const passphrase = c.env.APP_PASSPHRASE;
  if (!passphrase) {
    await next();
    return;
  }
  const token = parseCookie(c.req.header('Cookie'), SESSION_COOKIE_NAME);
  const valid = await verifySessionToken(token, getSessionSecret(c.env));
  if (!valid) {
    return c.json({ error: 'Unauthorized. Please sign in with your passphrase.' }, 401);
  }
  await next();
};

export const authRoutes = new Hono<{ Bindings: WorkerEnv }>();

authRoutes.get('/me', async (c) => {
  const passphrase = c.env.APP_PASSPHRASE;
  if (!passphrase) {
    return c.json({ authenticated: true, authRequired: false });
  }
  const token = parseCookie(c.req.header('Cookie'), SESSION_COOKIE_NAME);
  const authenticated = await verifySessionToken(token, getSessionSecret(c.env));
  return c.json({ authenticated, authRequired: true });
});

authRoutes.post('/login', async (c) => {
  const passphrase = c.env.APP_PASSPHRASE;
  if (!passphrase) {
    return c.json({ authenticated: true, authRequired: false });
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
  c.header('Set-Cookie', buildSessionCookie(token, SESSION_TTL_SEC, isHttps));
  return c.json({ authenticated: true, authRequired: true });
});

authRoutes.post('/logout', (c) => {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie('', 0, isHttps));
  return c.json({ authenticated: false });
});
