import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH, BUILD_SHA and BUILD_LABEL come from CI (see "CI contract" in CLAUDE.md).
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: {
    __BUILD_SHA__: JSON.stringify((process.env.BUILD_SHA ?? 'local').slice(0, 7)),
    __BUILD_LABEL__: JSON.stringify(process.env.BUILD_LABEL ?? 'dev'),
  },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { target: 'es2022' },
  plugins: [
    VitePWA({
      // The app offers a reload instead of refreshing under someone who is mid-commission.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png}'],
        cleanupOutdatedCaches: true,
        // PR previews live under this app's scope on the same origin; leave them alone.
        navigateFallbackDenylist: [/\/pr-preview\//],
      },
      manifest: {
        id: base,
        name: 'Wheelwork: astronomical clockmaking',
        short_name: 'Wheelwork',
        description:
          'Cut gears, win commissions and build a brass orrery that stays true for centuries.',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#0f1a1c',
        theme_color: '#0f1a1c',
        categories: ['games', 'education'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
