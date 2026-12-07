// Remember the window's size, position and maximized state between launches.
import { app, screen, type BrowserWindow, type Rectangle } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized: boolean;
}

const DEFAULT: WindowState = { width: 1200, height: 760, maximized: false };
const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');

/** True when enough of the window is on some display to grab it (monitors may have changed). */
function isVisible(b: Rectangle): boolean {
  return screen.getAllDisplays().some(({ workArea: w }) => {
    const ix = Math.min(b.x + b.width, w.x + w.width) - Math.max(b.x, w.x);
    const iy = Math.min(b.y + b.height, w.y + w.height) - Math.max(b.y, w.y);
    return ix >= 100 && iy >= 50;
  });
}

export function loadWindowState(): WindowState {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile(), 'utf8')) as Partial<WindowState>;
    const width = Number(s.width);
    const height = Number(s.height);
    if (!(width > 0 && height > 0)) return DEFAULT;
    const state: WindowState = { width, height, maximized: s.maximized === true };
    if (Number.isFinite(s.x) && Number.isFinite(s.y) && isVisible({ x: s.x!, y: s.y!, width, height })) {
      state.x = s.x;
      state.y = s.y;
    }
    return state;
  } catch {
    return DEFAULT;
  }
}

/** Save the window's normal (un-maximized) bounds whenever it moves, resizes or closes. */
export function trackWindowState(win: BrowserWindow) {
  let timer: NodeJS.Timeout | undefined;
  const save = () => {
    clearTimeout(timer);
    if (win.isDestroyed() || win.isMinimized()) return;
    const b = win.getNormalBounds();
    const state: WindowState = { x: b.x, y: b.y, width: b.width, height: b.height, maximized: win.isMaximized() };
    try {
      fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
      fs.writeFileSync(stateFile(), JSON.stringify(state));
    } catch {
      /* not critical */
    }
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(save, 500);
  };
  win.on('resize', later);
  win.on('move', later);
  win.on('maximize', save);
  win.on('unmaximize', save);
  win.on('close', save);
}
