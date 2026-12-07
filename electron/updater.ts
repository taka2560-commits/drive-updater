// Updates from GitHub Releases: check at launch and every 6 hours, download in the
// background, and let the user restart into the new version (or install on quit).
import { app, ipcMain, type BrowserWindow } from 'electron';
import electronUpdater from 'electron-updater'; // CommonJS package: default import from ESM

const { autoUpdater } = electronUpdater;

export type UpdateState =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'none'; checkedAt: number }
  | { state: 'available'; version: string }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'downloaded'; version: string }
  | { state: 'error'; message: string }
  | { state: 'unsupported' }; // development build: nothing to update

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

let status: UpdateState = app.isPackaged ? { state: 'idle' } : { state: 'unsupported' };
let getWindow: () => BrowserWindow | null = () => null;

function set(next: UpdateState) {
  status = next;
  const w = getWindow();
  if (w && !w.isDestroyed()) w.webContents.send('update-status', status);
}

function check() {
  if (!app.isPackaged) return;
  autoUpdater.checkForUpdates().catch((e: unknown) => set({ state: 'error', message: String((e as Error)?.message ?? e) }));
}

/** `beforeInstall` lets the app drop its close-to-tray guard so the window really closes. */
export function initUpdater(win: () => BrowserWindow | null, beforeInstall: () => void) {
  getWindow = win;

  ipcMain.handle('update-status', () => status);
  ipcMain.handle('update-check', () => {
    if (status.state === 'downloading' || status.state === 'downloaded' || status.state === 'checking') return status;
    check();
    return status;
  });
  ipcMain.handle('update-install', () => {
    if (status.state !== 'downloaded') return false;
    beforeInstall();
    // Let the reply reach the page before the app quits.
    setImmediate(() => autoUpdater.quitAndInstall());
    return true;
  });

  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => {
    if (status.state !== 'downloaded') set({ state: 'checking' });
  });
  autoUpdater.on('update-not-available', () => set({ state: 'none', checkedAt: Date.now() }));
  autoUpdater.on('update-available', (info) => set({ state: 'available', version: info.version }));
  autoUpdater.on('download-progress', (p) => {
    const version = 'version' in status ? status.version : '';
    set({ state: 'downloading', version, percent: Math.round(p.percent) });
  });
  autoUpdater.on('update-downloaded', (info) => set({ state: 'downloaded', version: info.version }));
  autoUpdater.on('error', (e) => {
    // Keep a finished download installable even if a later check fails (e.g. offline).
    if (status.state !== 'downloaded') set({ state: 'error', message: e?.message ?? String(e) });
  });

  setTimeout(check, 10_000); // after start-up work has settled
  setInterval(check, CHECK_EVERY_MS);
}
