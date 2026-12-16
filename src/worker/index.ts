import { Hono } from 'hono';
import type { WorkerEnv } from './env.ts';
import { authRoutes, requireAuth, requireUploadKey } from './auth.ts';
import { syncRoutes } from './routes/sync.ts';
import { trackRoutes, uploadRoutes } from './routes/tracks.ts';
import { coverRoutes } from './routes/covers.ts';
import { playlistRoutes } from './routes/playlists.ts';

export const app = new Hono<{ Bindings: WorkerEnv }>();

app.onError((err, c) => {
  console.error('Worker API error:', err);
  return c.json({ error: err instanceof Error ? err.message : 'Internal server error.' }, 500);
});

app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'cloudpulse-music', time: new Date().toISOString() });
});

app.route('/api/auth', authRoutes);

app.use('/api/*', requireAuth);

// Fail-closed owner upload key enforcement on all mutating endpoints
app.post('/api/tracks/upload', requireUploadKey);
app.patch('/api/tracks/:id', requireUploadKey);
app.delete('/api/tracks/:id', requireUploadKey);
app.use('/api/uploads/*', requireUploadKey);
app.put('/api/covers/:hash', requireUploadKey);
app.post('/api/playlists', requireUploadKey);
app.patch('/api/playlists/:id', requireUploadKey);
app.delete('/api/playlists/:id', requireUploadKey);

app.route('/api/sync', syncRoutes);
app.route('/api/tracks', trackRoutes);
app.route('/api/uploads', uploadRoutes);
app.route('/api/covers', coverRoutes);
app.route('/api/playlists', playlistRoutes);

app.all('*', async (c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ error: 'API route not found.' }, 404);
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
