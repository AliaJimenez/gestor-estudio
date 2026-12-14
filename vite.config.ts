import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { configDefaults, defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build works on GitHub Pages under /<repo>/ and offline.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A new version installs itself in the background and is used on the next open.
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Gestor de estudio',
        short_name: 'Estudio',
        description: 'Plan de estudio de 14 jornadas para la entrevista técnica.',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f9fa',
        theme_color: '#0b8a8f',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Everything the app needs is precached, so it opens in airplane mode.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2}'],
        navigateFallback: 'index.html',
        // Tapping a Pomodoro notification brings the app to the front.
        importScripts: ['sw-notifications.js'],
        // Story narration (about 27 MB) is cached as it plays, so it works offline after the first listen.
        runtimeCaching: [
          {
            urlPattern: /\/voices\/.+\.(mp3|json)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'voices', expiration: { maxEntries: 800 }, rangeRequests: true },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // The sync server has its own tests (cd sync && npm test).
    exclude: [...configDefaults.exclude, 'sync/**'],
  },
});
