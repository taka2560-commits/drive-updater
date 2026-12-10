import { app, BrowserWindow, ipcMain, shell, dialog, nativeImage, powerMonitor } from 'electron';
import { join, dirname, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { watch, type FSWatcher } from 'chokidar';
import { createLimiter, type Limiter } from './limiter';
import { registerUsageIpc } from './usage';
import { registerDiskIpc } from './disks';
import { appIconPath } from './appPaths';
import { applyAutoStart, getAppSettings, updateAppSettings, type AppSettings } from './appSettings';
import { initUpdater } from './updater';
import { createTray, destroyTray, hasTray, setTrayRecent, showTrayHint, type RecentItem } from './tray';
import { registerScanCacheIpc } from './scanCache';
import { markSearchIndexDirty, registerSearchIpc } from './searchIndex';
import { loadWindowState, trackWindowState } from './windowState';

const __dirname = dirname(fileURLToPath(import.meta.url));

let win: BrowserWindow | null = null;
// Set when the app should really exit (tray menu "終了", OS shutdown, update install).
let quitting = false;

function showWindow() {
  if (!win) {
    createWindow(true);
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function syncTray(s: AppSettings) {
  if (s.tray) {
    createTray({
      show: showWindow,
      openUsage: () => {
        showWindow();
        const wc = win?.webContents;
        if (!wc) return;
        if (wc.isLoading()) wc.once('did-finish-load', () => wc.send('navigate', 'usage'));
        else wc.send('navigate', 'usage');
      },
      quit: () => {
        quitting = true;
        app.quit();
      },
    });
  } else {
    destroyTray();
  }
}

function createWindow(show = true) {
  const devIcon = appIconPath('png');
  const state = loadWindowState();
  win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 1024,
    minHeight: 640,
    show,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#222629',
    icon: fs.existsSync(devIcon) ? devIcon : undefined,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
    },
  });
  // maximize() also shows a hidden window: when starting in the tray, wait until it is shown.
  if (state.maximized) {
    if (show) win.maximize();
    else win.once('show', () => win?.maximize());
  }
  trackWindowState(win);

  // With the tray on, × hides the window instead of quitting (the tray menu really quits).
  win.on('close', (e) => {
    if (quitting || !getAppSettings().tray || !hasTray()) return;
    e.preventDefault();
    win?.hide();
    if (!getAppSettings().trayHintShown) {
      updateAppSettings({ trayHintShown: true });
      showTrayHint();
    }
  });
  // Windows sign-out/shutdown closes windows without 'before-quit': never block it.
  win.on('session-end', () => {
    quitting = true;
  });
  win.on('closed', () => {
    win = null;
  });

  // ファイルをドロップしたときなどに、アプリ画面が別ページへ置き換わらないようにする
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(join(__dirname, '../dist/index.html'));
  }
}

// 二重起動を防ぎ、2つ目の起動では既存ウィンドウを前面に出す
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showWindow);
  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('com.example.localupdater');
    powerMonitor.on('shutdown', () => {
      quitting = true;
    });
    const settings = getAppSettings();
    syncTray(settings);
    // Started at sign-in: stay in the tray (only when there is a tray to come back from).
    const hidden = process.argv.includes('--hidden') && settings.tray;
    createWindow(!hidden);
  });
}

app.on('before-quit', () => {
  quitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
  else showWindow();
});

// 動作設定（トレイ常駐・自動起動）
ipcMain.handle('get-app-settings', () => {
  const { tray, autoStart } = getAppSettings();
  return { tray, autoStart };
});
ipcMain.handle('set-app-settings', (_e, patch: Partial<Pick<AppSettings, 'tray' | 'autoStart'>>) => {
  const before = getAppSettings();
  const next = updateAppSettings({ tray: patch?.tray, autoStart: patch?.autoStart });
  if (next.tray !== before.tray) syncTray(next);
  if (next.autoStart !== before.autoStart) applyAutoStart(next.autoStart);
  return { tray: next.tray, autoStart: next.autoStart };
});

// トレイの「最近更新したファイル」（renderer の一覧から上位を受け取る）
ipcMain.on('tray-recent', (_e, items: RecentItem[]) => {
  if (!Array.isArray(items)) return;
  setTrayRecent(
    items.filter((i) => i && typeof i.name === 'string' && typeof i.path === 'string').map((i) => ({ name: i.name, path: i.path })),
  );
});

registerUsageIpc();
registerDiskIpc();
registerScanCacheIpc();
registerSearchIpc();
initUpdater(
  () => win,
  () => {
    quitting = true;
  },
);

// デフォルトのディレクトリパスを返す
ipcMain.handle('get-default-paths', () => ({
  desktop: app.getPath('desktop'),
  documents: app.getPath('documents'),
  downloads: app.getPath('downloads'),
}));

// フォルダ選択ダイアログ
ipcMain.handle('select-folder', async () => {
  if (!win) return null;
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    properties: ['openDirectory'],
  });
  if (canceled) return null;
  return { name: path.basename(filePaths[0]), path: filePaths[0] };
});

// OSネイティブアクション
ipcMain.handle('open-path', (_e, p: string) => shell.openPath(p));
ipcMain.handle('show-in-folder', (_e, p: string) => shell.showItemInFolder(p));

// ファイル/フォルダをゴミ箱へ移動（復元可能）
ipcMain.handle('trash-item', async (_e, p: string) => {
  try {
    await shell.trashItem(p);
    return true;
  } catch {
    return false;
  }
});

// 外部リンク（GitHub のみ許可）
ipcMain.handle('open-external', (_e, url: string) => {
  if (typeof url === 'string' && /^https:\/\/github\.com\//.test(url)) return shell.openExternal(url);
});

// Windows で使えないファイル名（renderer 側 lib/fileName.ts と同じ規則）
const INVALID_NAME_CHARS = /[\\/:*?"<>|]/;
const hasControlChar = (s: string) => [...s].some((c) => c.charCodeAt(0) < 32);
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const CASE_INSENSITIVE_FS = process.platform === 'win32' || process.platform === 'darwin';

// ファイル/フォルダ名を変更し、新しいパスを返す（失敗時 null）
ipcMain.handle('rename-item', (_e, oldPath: string, newName: string) => {
  try {
    if (
      typeof newName !== 'string' ||
      !newName ||
      newName === '.' ||
      newName === '..' ||
      INVALID_NAME_CHARS.test(newName) ||
      hasControlChar(newName) ||
      /[. ]$/.test(newName) ||
      RESERVED_NAMES.test(newName)
    ) {
      return null; // 別フォルダへの移動や不正な名前は許可しない
    }
    const next = path.join(path.dirname(oldPath), newName);
    // 大文字小文字だけの変更は「同じファイル」なので存在チェックを飛ばす
    const sameFile = CASE_INSENSITIVE_FS && next.toLowerCase() === oldPath.toLowerCase();
    if (!sameFile && fs.existsSync(next)) return null; // 同名が既に存在
    fs.renameSync(oldPath, next);
    return next;
  } catch {
    return null;
  }
});

// テキストファイルの内容を返す（256KB上限・失敗時 null）。UTF-8 で読めなければ Shift_JIS として解釈
ipcMain.handle('read-text', (_e, filePath: string) => {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size > 256 * 1024) return null;
    const buf = fs.readFileSync(filePath);
    if (buf.subarray(0, 4096).includes(0)) return null; // バイナリ
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      try {
        return new TextDecoder('shift_jis').decode(buf);
      } catch {
        return buf.toString('utf8');
      }
    }
  } catch {
    return null;
  }
});

// FileEntry 型（renderer 側の types.ts と一致させる）
interface FileEntry {
  path: string;
  name: string;
  ext: string;
  folder: string;
  sizeBytes: number;
  modifiedAt: number;
  accessedAt: number;
  createdAt: number;
  isDir: boolean;
}

// 指定パス（スター付きなど）の現在の情報を返す。存在しないものは含めない
ipcMain.handle('stat-paths', async (_e, paths: string[]) => {
  const out = await Promise.all(
    (Array.isArray(paths) ? paths : []).map(async (p): Promise<FileEntry | null> => {
      try {
        const stat = await fs.promises.stat(p);
        const name = basename(p);
        return {
          path: p,
          name,
          ext: stat.isDirectory() ? '' : extname(name).slice(1).toLowerCase(),
          folder: '',
          sizeBytes: stat.isDirectory() ? 0 : stat.size,
          modifiedAt: stat.mtime.getTime(),
          accessedAt: stat.atime.getTime(),
          createdAt: stat.birthtime.getTime(),
          isDir: stat.isDirectory(),
        };
      } catch {
        return null;
      }
    }),
  );
  return out.filter((f): f is FileEntry => f !== null);
});


// ディレクトリを走査してファイル + サブフォルダを返す（非同期。UI をブロックしない）
async function scanDir(
  dir: string,
  folderKey: string,
  recursive: boolean,
  excludeSet: Set<string>,
  limit: Limiter,
): Promise<FileEntry[]> {
  let entries: fs.Dirent[];
  try {
    entries = await limit(() => fs.promises.readdir(dir, { withFileTypes: true }));
  } catch {
    return [];
  }

  const perEntry = await Promise.all(
    entries.map(async (dirent): Promise<FileEntry[]> => {
      const entry = dirent.name;
      // Office のロックファイル (~$...) とドットファイルは対象外
      if (entry.startsWith('.') || entry.startsWith('~$')) return [];
      // Exclude on whole-name match (case-insensitive), not substring: a keyword
      // like "dist" hides a folder/file *named* dist, never "distribution.pdf".
      if (excludeSet.has(entry.toLowerCase())) return [];

      const fullPath = path.join(dir, entry);
      let stat: fs.Stats;
      try {
        stat = await limit(() => fs.promises.stat(fullPath));
      } catch {
        return [];
      }

      if (stat.isDirectory()) {
        const self: FileEntry = {
          path: fullPath,
          name: entry,
          ext: '',
          folder: folderKey,
          sizeBytes: 0,
          modifiedAt: stat.mtime.getTime(),
          accessedAt: stat.atime.getTime(),
          createdAt: stat.birthtime.getTime(),
          isDir: true,
        };
        // シンボリックリンク/ジャンクションは辿らない（循環参照の防止）
        if (!recursive || dirent.isSymbolicLink()) return [self];
        const children = await scanDir(fullPath, folderKey, recursive, excludeSet, limit);
        return [self, ...children];
      }
      return [
        {
          path: fullPath,
          name: entry,
          ext: extname(entry).slice(1).toLowerCase(),
          folder: folderKey,
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.getTime(),
          accessedAt: stat.atime.getTime(),
          createdAt: stat.birthtime.getTime(),
          isDir: false,
        },
      ];
    }),
  );
  return perEntry.flat();
}

// 複数フォルダをスキャンして FileEntry[] を返す
ipcMain.handle(
  'scan-folders',
  async (
    _e,
    folders: { key: string; path: string }[],
    recursive = false,
    excludeKeywords: string[] = [],
  ) => {
    const excludeSet = new Set(excludeKeywords.map((k) => k.toLowerCase()));
    const limit = createLimiter(64);
    const perFolder = await Promise.all(
      folders.map((folder) => scanDir(folder.path, folder.key, recursive, excludeSet, limit)),
    );
    return perFolder.flat();
  },
);

// 画像プレビュー: Base64 データURLを返す（25MB 超は読み込まない）
ipcMain.handle('read-image', async (_e, filePath: string) => {
  try {
    if (fs.statSync(filePath).size > 25 * 1024 * 1024) return null;
    const data = fs.readFileSync(filePath);
    const ext = extname(filePath).slice(1).toLowerCase();
    const mime = ext === 'jpg' ? 'jpeg' : ext === 'svg' ? 'svg+xml' : ext;
    return `data:image/${mime};base64,${data.toString('base64')}`;
  } catch {
    return null;
  }
});

// 一覧からほかのアプリ（エクスプローラー・メール・CAD など）へファイルをドラッグで渡す
let dragIcon: Electron.NativeImage | null = null;
function getDragIcon() {
  if (!dragIcon || dragIcon.isEmpty()) dragIcon = nativeImage.createFromPath(appIconPath('png')).resize({ width: 32, height: 32 });
  return dragIcon;
}
ipcMain.on('start-drag', (e, paths: string[]) => {
  const files = (Array.isArray(paths) ? paths : []).filter((p) => typeof p === 'string' && fs.existsSync(p));
  if (files.length === 0) return;
  e.sender.startDrag({ file: files[0], files, icon: getDragIcon() });
});

// ファイル監視 (Chokidar) — 複数フォルダを監視し、変更をデバウンスして通知
let watcher: FSWatcher | null = null;
let notifyTimer: NodeJS.Timeout | null = null;

// 監視は常に直下1階層のみ。サブフォルダ込みの一覧では、数万ファイルを chokidar で再帰監視すると
// 初回走査だけでファイル処理の待ち行列を占有し、スキャン結果が数十秒返らなくなるため、
// 深い階層の変更は renderer 側のウィンドウ復帰時/定期の再スキャンで拾う。
ipcMain.on('start-watch', (_e, paths: string[]) => {
  const valid = [...new Set((paths ?? []).filter((p) => p && fs.existsSync(p)))];
  if (valid.length === 0) return;

  if (watcher) void watcher.close();
  watcher = watch(valid, {
    // dotfiles と node_modules は無視
    ignored: /(^|[/\\])(\.|node_modules([/\\]|$))/,
    persistent: true,
    ignoreInitial: true,
    depth: 0,
  });

  // EPERM/EACCES（監視中フォルダの削除など）は 'error' として届く。リスナーが無いと
  // メインプロセスが未捕捉例外で落ちるため、握りつぶして監視を続ける。
  watcher.on('error', () => {});

  watcher.on('all', (_eventName: string, filePath: string) => {
    if (basename(filePath).startsWith('.') || basename(filePath).startsWith('~$')) return;
    markSearchIndexDirty();
    // Debounce: filesystem bursts collapse into one renderer refresh.
    if (notifyTimer) clearTimeout(notifyTimer);
    notifyTimer = setTimeout(() => {
      if (win) win.webContents.send('files-changed');
    }, 300);
  });
});
