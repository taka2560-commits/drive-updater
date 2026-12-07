import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron';
import renderer from 'vite-plugin-electron-renderer';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// Production builds get a strict CSP. Not in dev: Vite's HMR relies on inline scripts.
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:";

// https://vite.dev/config/
export default defineConfig({
  // Single source of truth for the version shown in the About tab.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    {
      name: 'csp-meta',
      apply: 'build',
      transformIndexHtml: (html) =>
        html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
    },
    react(),
    electron([
      {
        // Main process entry → dist-electron/main.js (matches package.json "main").
        entry: 'electron/main.ts',
        vite: {
          build: {
            // Loaded from node_modules at run time (electron-builder ships "dependencies").
            rolldownOptions: { external: ['electron-updater'] },
          },
        },
      },
      {
        entry: 'electron/preload.ts',
        onstart(args) {
          // Reload the renderer when the preload script changes.
          args.reload();
        },
        vite: {
          build: {
            // Electron preload scripts run with sandbox enabled by default,
            // which requires CommonJS. Build as a CJS lib so it emits
            // preload.cjs with require() (not ESM import) under "type":"module".
            lib: {
              entry: 'electron/preload.ts',
              formats: ['cjs'],
              fileName: () => 'preload.cjs',
            },
          },
        },
      },
    ]),
    renderer(),
  ],
});
