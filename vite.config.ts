import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

import pkg from './package.json' with { type: 'json' }
import { existsSync, statSync } from 'node:fs'
import { loadEnv, type Plugin } from 'vite'

/** Fills %APP_VERSION%, %APK_SIZE% and %CONTACT_EMAIL% in the website pages. */
function sitePlaceholders(): Plugin {
  const env = loadEnv('production', process.cwd(), '')
  const apk = 'public/download/ZenRide.apk'
  const size = existsSync(apk) ? `${(statSync(apk).size / 1024 / 1024).toFixed(1)} MB` : '5 MB'
  const email = env.VITE_CONTACT_EMAIL || process.env.VITE_CONTACT_EMAIL || 'hello@thenurulamin.com'
  return {
    name: 'site-placeholders',
    transformIndexHtml(html) {
      if (!email && html.includes('%CONTACT_EMAIL%')) this?.warn?.('VITE_CONTACT_EMAIL is not set')
      return html.replaceAll('%APP_VERSION%', pkg.version).replaceAll('%APK_SIZE%', size).replaceAll('%CONTACT_EMAIL%', email)
    },
  }
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    rollupOptions: {
      input: {
        site: resolve(import.meta.dirname, 'index.html'),
        app: resolve(import.meta.dirname, 'app/index.html'),
        privacy: resolve(import.meta.dirname, 'privacy/index.html'),
        terms: resolve(import.meta.dirname, 'terms/index.html'),
      },
    },
  },
  plugins: [
    sitePlaceholders(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'ZenRide — Ride Log',
        short_name: 'ZenRide',
        description: 'Fuel, mileage and service log for your bikes, scooters and cars.',
        theme_color: '#FFFFFF',
        background_color: '#FFFFFF',
        display: 'standalone',
        orientation: 'portrait',
        id: '/app/',
        start_url: '/app/',
        scope: '/app/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Log fuel', url: '/app/#/fuel/new', icons: [{ src: '/pwa-192.png', sizes: '192x192' }] },
          { name: 'Record trip', url: '/app/#/trip/record', icons: [{ src: '/pwa-192.png', sizes: '192x192' }] },
          { name: 'Log service', url: '/app/#/service/new', icons: [{ src: '/pwa-192.png', sizes: '192x192' }] },
          { name: 'Log expense', url: '/app/#/expense/new', icons: [{ src: '/pwa-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        navigateFallback: '/app/index.html',
        navigateFallbackAllowlist: [/^\/app/],
      },
    }),
  ],
})
