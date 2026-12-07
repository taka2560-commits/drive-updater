// Settings the main process needs before any page loads (tray, start with Windows).
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export interface AppSettings {
  /** Closing the window keeps the app running in the notification area. */
  tray: boolean;
  /** Start (hidden in the tray) when the user signs in. */
  autoStart: boolean;
  /** The "still running in the tray" hint has been shown once. */
  trayHintShown: boolean;
}

const DEFAULTS: AppSettings = { tray: true, autoStart: false, trayHintShown: false };
const file = () => path.join(app.getPath('userData'), 'settings.json');

let cache: AppSettings | null = null;

export function getAppSettings(): AppSettings {
  if (cache) return cache;
  try {
    const raw = JSON.parse(fs.readFileSync(file(), 'utf8')) as Partial<AppSettings>;
    cache = {
      tray: typeof raw.tray === 'boolean' ? raw.tray : DEFAULTS.tray,
      autoStart: typeof raw.autoStart === 'boolean' ? raw.autoStart : DEFAULTS.autoStart,
      trayHintShown: raw.trayHintShown === true,
    };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache;
}

export function updateAppSettings(patch: Partial<AppSettings>): AppSettings {
  const next = { ...getAppSettings() };
  for (const k of Object.keys(DEFAULTS) as (keyof AppSettings)[]) {
    if (typeof patch[k] === 'boolean') next[k] = patch[k] as boolean;
  }
  cache = next;
  try {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    fs.writeFileSync(file(), JSON.stringify(next));
  } catch {
    /* keep the in-memory value */
  }
  return next;
}

/** Register / unregister the app to start at sign-in (Windows and macOS). */
export function applyAutoStart(on: boolean) {
  if (!app.isPackaged) return; // a dev build would register the bare Electron binary
  app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] });
}
