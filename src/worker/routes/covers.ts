import { Hono } from 'hono';
import type { WorkerEnv } from '../env.ts';

const ALLOWED_COVER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const coverRoutes = new Hono<{ Bindings: WorkerEnv }>();

coverRoutes.on('HEAD', '/:hash', async (c) => {
  const hash = c.req.param('hash');
  if (!/^[a-f0-9]{16,64}$/i.test(hash)) {
    return c.body(null, 400);
  }
  const head = await c.env.MUSIC_BUCKET.head(`covers/${hash}`);
  if (!head) {
    return c.body(null, 404);
  }
  return c.body(null, 200, {
    'Content-Type': head.httpMetadata?.contentType ?? 'image/jpeg',
    'Content-Length': String(head.size),
  });
});

coverRoutes.put('/:hash', async (c) => {
  const hash = c.req.param('hash');
  if (!/^[a-f0-9]{16,64}$/i.test(hash)) {
    return c.json({ error: 'Invalid cover hash.' }, 400);
  }
  const contentType = c.req.header('Content-Type') ?? 'image/jpeg';
  if (!ALLOWED_COVER_TYPES.has(contentType)) {
    return c.json({ error: 'Unsupported cover image type.' }, 415);
  }
  if (!c.req.raw.body) {
    return c.json({ error: 'Missing image body.' }, 400);
  }

  await c.env.MUSIC_BUCKET.put(`covers/${hash}`, c.req.raw.body, {
    httpMetadata: { contentType },
  });

  return c.json({ coverKey: hash }, 201);
});

coverRoutes.get('/:hash', async (c) => {
  const hash = c.req.param('hash');
  if (!/^[a-f0-9]{16,64}$/i.test(hash)) {
    return c.json({ error: 'Invalid cover hash.' }, 400);
  }
  const obj = await c.env.MUSIC_BUCKET.get(`covers/${hash}`);
  if (!obj) {
    return c.json({ error: 'Cover not found.' }, 404);
  }

  return new Response(obj.body, {
    status: 200,
    headers: {
      'Content-Type': obj.httpMetadata?.contentType ?? 'image/jpeg',
      'Content-Length': String(obj.size),
      'Cache-Control': 'private, max-age=31536000, immutable',
      ETag: obj.httpEtag,
    },
  });
});
