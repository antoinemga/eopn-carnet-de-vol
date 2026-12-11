import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Maquette jouable du système « Stark ». Construite à part : n'affecte ni src/ ni le build de l'appli.
// npx vite --config design/vite.config.ts           (développement)
// npx vite build --config design/vite.config.ts     (sortie dans design/dist/)
export default defineConfig({
  root: fileURLToPath(new URL('./playground', import.meta.url)),
  base: './',
  plugins: [react()],
  build: { outDir: fileURLToPath(new URL('./dist', import.meta.url)), emptyOutDir: true, assetsInlineLimit: 0 },
});
