import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: [
        'favicon.svg',
        'icons/apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-512-maskable.png',
      ],
      manifest: {
        name: 'CloudPulse Music',
        short_name: 'CloudPulse',
        description: 'Personal offline-first music player synced with Cloudflare',
        start_url: '/?source=pwa',
        scope: '/',
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#FFFFFF',
        categories: ['music', 'entertainment'],
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Sync Library',
            short_name: 'Sync',
            description: 'Sync your Cloudflare music repo to this device',
            url: '/?view=offline&action=sync',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Offline Tracks',
            short_name: 'Offline',
            description: 'Browse downloaded offline tracks',
            url: '/?view=library&offline=1',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
          },
          ...(process.env.VITE_ENABLE_UPLOAD_UI === 'true'
            ? [
                {
                  name: 'Upload Music',
                  short_name: 'Upload',
                  description: 'Upload audio files to Cloudflare R2',
                  url: '/?view=upload',
                  icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
                },
              ]
            : []),
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/music-metadata')) {
            return 'music-metadata';
          }
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
            return 'react-vendor';
          }
        },
      },
    },
  },
});
