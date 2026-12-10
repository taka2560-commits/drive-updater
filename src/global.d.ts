// Type declaration for the Electron preload bridge.
// window.localUpdater is undefined in browser-only (dev) mode.
interface LocalUpdaterAPI {
  openPath: (p: string) => Promise<void>;
  showInFolder: (p: string) => Promise<void>;
  openExternal: (url: string) => Promise<void>;
  getDefaultPaths: () => Promise<{ desktop: string; documents: string; downloads: string }>;
  selectFolder: () => Promise<{ name: string; path: string } | null>;
  scanFolders: (
    folders: { key: string; path: string }[],
    recursive: boolean,
    excludeKeywords: string[],
  ) => Promise<import('./types').FileEntry[]>;
  readImage: (path: string) => Promise<string | null>;
  readText: (path: string) => Promise<string | null>;
  loadScanCache: (key: string) => Promise<{ savedAt: number; files: import('./types').FileEntry[] } | null>;
  saveScanCache: (key: string, files: import('./types').FileEntry[]) => Promise<void>;
  statPaths: (paths: string[]) => Promise<import('./types').FileEntry[]>;
  trashItem: (path: string) => Promise<boolean>;
  renameItem: (oldPath: string, newName: string) => Promise<string | null>;
  startWatch: (paths: string[], recursive: boolean) => void;
  quickSearch: (query: string, roots: string[], exclude: string[]) => Promise<import('./types').QuickSearchResult>;
  startDrag: (paths: string[]) => void;
  getAppSettings: () => Promise<{ tray: boolean; autoStart: boolean }>;
  setAppSettings: (patch: { tray?: boolean; autoStart?: boolean }) => Promise<{ tray: boolean; autoStart: boolean }>;
  setTrayRecent: (items: { name: string; path: string }[]) => void;
  onNavigate: (cb: (screen: string) => void) => () => void;
  getUpdateStatus: () => Promise<import('./types').UpdateState>;
  checkForUpdate: () => Promise<import('./types').UpdateState>;
  installUpdate: () => Promise<boolean>;
  onUpdateStatus: (cb: (s: import('./types').UpdateState) => void) => () => void;
  analyzeUsage: (root: string) => Promise<import('./types').UsageAnalyzeResult>;
  checkUsageDups: (root: string) => Promise<import('./types').UsageAnalyzeResult>;
  removeFromUsage: (root: string, path: string, isDir: boolean, bytes: number) => Promise<boolean>;
  cancelUsage: () => Promise<void>;
  usageStatus: () => Promise<import('./types').UsageProgress | null>;
  getUsageNode: (root: string, path: string) => Promise<import('./types').UsageNode | null>;
  listUsage: () => Promise<import('./types').UsageSummary[]>;
  listDisks: (force?: boolean) => Promise<import('./types').DiskInfo[]>;
  onUsageProgress: (cb: (p: import('./types').UsageProgress) => void) => () => void;
  onFilesChanged: (cb: () => void) => () => void;
}

interface Window {
  localUpdater?: LocalUpdaterAPI;
}

// Injected by vite.config.ts from package.json ("version").
declare const __APP_VERSION__: string;
