import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-cpvs.png', 'logo-cpvs.png'],
      manifest: {
        name: 'CPVS Trazabilidad Biomédica',
        short_name: 'CPVS Biomédico',
        description:
          'Gestión, trazabilidad y bioseguridad de equipamiento biomédico — Clínica Privada Vélez Sarsfield',
        lang: 'es-AR',
        theme_color: '#07599b',
        background_color: '#f4f7ff',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/docs/, /^\/health$/],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // La API siempre va a la red: nunca se cachean datos clínicos.
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api') ||
              url.pathname.includes('/api/') ||
              url.port === '3001',
            handler: 'NetworkOnly',
          },
          {
            // Assets estáticos: cache-first para que la PWA abra rápido sin red.
            urlPattern: /\.(?:js|css|woff2?|png|svg|ico)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cpvs-assets',
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
  },
});
