import { defineConfig } from 'vitest/config';
import { contenu } from './src/content/vite-contenu';

export default defineConfig({
  plugins: [contenu()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'design/stark/**/*.test.ts'],
  },
});
