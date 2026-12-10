import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('localUpdater', {
  openPath: (p: string) => ipcRenderer.invoke('open-path', p),
  showInFolder: (p: string) => ipcRenderer.invoke('show-in-folder', p),
  openExternal: (url: string) => ipcRenderer.invoke('open-external', url),
  getDefaultPaths: () => ipcRenderer.invoke('get-default-paths'),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  scanFolders: (
    folders: { key: string; path: string }[],
    recursive: boolean,
    excludeKeywords: string[],
  ) => ipcRenderer.invoke('scan-folders', folders, recursive, excludeKeywords),
  readImage: (path: string) => ipcRenderer.invoke('read-image', path),
  readText: (path: string) => ipcRenderer.invoke('read-text', path),
  loadScanCache: (key: string) => ipcRenderer.invoke('scan-cache-load', key),
  saveScanCache: (key: string, files: unknown[]) => ipcRenderer.invoke('scan-cache-save', key, files),
  statPaths: (paths: string[]) => ipcRenderer.invoke('stat-paths', paths),
  trashItem: (path: string) => ipcRenderer.invoke('trash-item', path),
  renameItem: (oldPath: string, newName: string) =>
    ipcRenderer.invoke('rename-item', oldPath, newName),
  startWatch: (paths: string[], recursive: boolean) =>
    ipcRenderer.send('start-watch', paths, recursive),
  quickSearch: (query: string, roots: string[], exclude: string[]) =>
    ipcRenderer.invoke('quick-search', query, roots, exclude),
  startDrag: (paths: string[]) => ipcRenderer.send('start-drag', paths),
  getAppSettings: () => ipcRenderer.invoke('get-app-settings'),
  setAppSettings: (patch: { tray?: boolean; autoStart?: boolean }) => ipcRenderer.invoke('set-app-settings', patch),
  setTrayRecent: (items: { name: string; path: string }[]) => ipcRenderer.send('tray-recent', items),
  onNavigate: (cb: (screen: string) => void) => {
    const listener = (_e: unknown, screen: string) => cb(screen);
    ipcRenderer.on('navigate', listener);
    return () => ipcRenderer.off('navigate', listener);
  },
  getUpdateStatus: () => ipcRenderer.invoke('update-status'),
  checkForUpdate: () => ipcRenderer.invoke('update-check'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdateStatus: (cb: (s: unknown) => void) => {
    const listener = (_e: unknown, s: unknown) => cb(s);
    ipcRenderer.on('update-status', listener);
    return () => ipcRenderer.off('update-status', listener);
  },
  analyzeUsage: (root: string) => ipcRenderer.invoke('usage-analyze', root),
  checkUsageDups: (root: string) => ipcRenderer.invoke('usage-dups', root),
  removeFromUsage: (root: string, path: string, isDir: boolean, bytes: number) =>
    ipcRenderer.invoke('usage-remove', root, path, isDir, bytes),
  cancelUsage: () => ipcRenderer.invoke('usage-cancel'),
  usageStatus: () => ipcRenderer.invoke('usage-status'),
  getUsageNode: (root: string, path: string) => ipcRenderer.invoke('usage-node', root, path),
  listUsage: () => ipcRenderer.invoke('usage-list'),
  listDisks: (force?: boolean) => ipcRenderer.invoke('list-disks', force === true),
  onUsageProgress: (cb: (p: unknown) => void) => {
    const listener = (_e: unknown, p: unknown) => cb(p);
    ipcRenderer.on('usage-progress', listener);
    return () => ipcRenderer.off('usage-progress', listener);
  },
  // The IPC event (and its sender) stays in the preload; the page only gets a plain call.
  onFilesChanged: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('files-changed', listener);
    return () => ipcRenderer.off('files-changed', listener);
  },
});
