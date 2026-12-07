// Notification-area (tray) icon: reopen the window, open a recent file, or quit.
import { Menu, Tray, nativeImage, shell, type MenuItemConstructorOptions } from 'electron';
import { appIconPath } from './appPaths';

export interface RecentItem {
  name: string;
  path: string;
}

interface TrayActions {
  show: () => void;
  openUsage: () => void;
  quit: () => void;
}

let tray: Tray | null = null;
let recent: RecentItem[] = [];
let actions: TrayActions | null = null;

function buildMenu() {
  if (!tray || !actions) return;
  const a = actions;
  const recentItems: MenuItemConstructorOptions[] = recent.length
    ? recent.map((r) => ({ label: r.name.replace(/&/g, '&&'), click: () => void shell.openPath(r.path) }))
    : [{ label: '（まだありません）', enabled: false }];
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'LocalUpdater を開く', click: a.show },
      { label: '最近更新したファイル', submenu: recentItems },
      { label: '容量分析を開く', click: a.openUsage },
      { type: 'separator' },
      { label: '終了', click: a.quit },
    ]),
  );
}

export function createTray(a: TrayActions): Tray {
  if (tray) return tray;
  actions = a;
  const size = process.platform === 'darwin' ? 18 : 16;
  const icon = nativeImage.createFromPath(appIconPath(process.platform === 'win32' ? 'ico' : 'png'));
  tray = new Tray(icon.isEmpty() ? icon : icon.resize({ width: size, height: size }));
  tray.setToolTip('LocalUpdater');
  tray.on('click', a.show);
  buildMenu();
  return tray;
}

export function destroyTray() {
  tray?.destroy();
  tray = null;
}

export function hasTray() {
  return tray !== null;
}

export function setTrayRecent(items: RecentItem[]) {
  recent = items.slice(0, 10);
  buildMenu();
}

/** One-time hint after the window is first hidden to the tray (Windows balloon). */
export function showTrayHint() {
  if (process.platform !== 'win32' || !tray) return;
  tray.displayBalloon({
    iconType: 'info',
    title: 'LocalUpdater は動作中です',
    content: 'タスクトレイのアイコンから再表示できます。完全に終了するにはアイコンを右クリック →「終了」。',
  });
}
