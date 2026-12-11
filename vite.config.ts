import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { contenu } from './src/content/vite-contenu';

// Chemins relatifs : l'application fonctionne servie depuis n'importe quel dossier (Cloudflare Pages, aperçu, fichier local).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    contenu(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null, // enregistré dans main.tsx, hors cadre d'aperçu
      includeAssets: ['favicon.svg', 'icons/icon-180.png', 'img/*.webp'],
      manifest: {
        name: 'EOPN · Carnet de vol',
        short_name: 'Carnet EOPN',
        description: "Entraînement personnel aux sélections EOPN : calcul, lecture d'instruments, progression. Document non officiel.",
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0A1729',
        theme_color: '#0A1729',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Tout est précaché : l'application doit marcher hors ligne, en avion compris.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
});
