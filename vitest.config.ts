import { defineConfig } from 'vitest/config';

// Kept apart from vite.config.ts, whose Electron plugins would start the app.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'electron/**/*.test.ts'],
  },
});
