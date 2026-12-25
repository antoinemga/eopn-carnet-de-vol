import { defineConfig } from 'vitest/config';
import { contenu } from './src/content/vite-contenu';

export default defineConfig({
  plugins: [contenu()],
  test: {
    environment: 'node',
    testTimeout: 30_000, // les générateurs sont éprouvés sur des milliers de graines : 2 s ici, plus de 5 s sur les serveurs de GitHub
    include: ['src/**/*.test.ts', 'design/stark/**/*.test.ts'],
  },
});
