import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        // Keep Firebase Auth and Firestore cleanly split so login never loads Firestore
        manualChunks(id) {
          if (id.includes('firebase/firestore')) return 'firebase-firestore';
          if (id.includes('firebase/auth')) return 'firebase-auth';
          if (id.includes('firebase/app')) return 'firebase-app';
          return undefined;
        },
      },
    },
  },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Credit Tracker — B.Tech AI & DS',
        short_name: 'Credit Tracker',
        description: 'Private B.Tech AI & DS (Regulation 2024) credit tracker — 169 credits.',
        theme_color: '#080d1a',
        background_color: '#080d1a',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        // Cache ONLY static app shell files. Never cache Firestore, Auth, or API responses.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
        navigateFallbackDenylist: [/^\/__/],
        runtimeCaching: [],
      },
    }),
  ],
});
