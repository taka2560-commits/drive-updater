// The last file list, saved so the next launch can show it at once while a fresh scan runs.
import { app, ipcMain } from 'electron';
import path from 'node:path';
import { readGzipJson, writeGzipJson } from './gzipJson';

interface ScanCache {
  key: string;
  savedAt: number;
  files: unknown[];
}

const cacheFile = () => path.join(app.getPath('userData'), 'scan-cache.json.gz');

export function registerScanCacheIpc() {
  ipcMain.handle('scan-cache-load', async (_e, key: string) => {
    const c = await readGzipJson<ScanCache>(cacheFile());
    // A different folder set / setting would show the wrong files: ignore it.
    return c && c.key === key && Array.isArray(c.files) ? { savedAt: c.savedAt, files: c.files } : null;
  });

  ipcMain.handle('scan-cache-save', async (_e, key: string, files: unknown[]) => {
    if (typeof key !== 'string' || !Array.isArray(files)) return;
    await writeGzipJson(cacheFile(), { key, savedAt: Date.now(), files } satisfies ScanCache).catch(() => {});
  });
}
