import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'My Language Tutor — Tiếng Anh & Tiếng Trung',
        short_name: 'Language Tutor',
        description:
          'Ứng dụng học tiếng Anh & tiếng Trung cá nhân và theo nhóm, hỗ trợ offline, đồng bộ PC ↔ iPhone và AI Tutor sửa lỗi.',
        start_url: './',
        display: 'standalone',
        background_color: '#F7F6F2',
        theme_color: '#0D7A6F',
        lang: 'vi',
        scope: './',
        orientation: 'portrait',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const match = id.match(/src\/data\/en-vocab\/(a1|a2|b1|b2|c1|c2)\.json$/);
          if (match) return `en-vocab-${match[1]}`;
        },
      },
    },
  },
});
