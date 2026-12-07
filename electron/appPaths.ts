import { app } from 'electron';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** The app icon: build/ in development, copied next to the app (extraResources) when installed. */
export function appIconPath(kind: 'png' | 'ico'): string {
  return app.isPackaged ? join(process.resourcesPath, `icon.${kind}`) : join(here, `../build/icon.${kind}`);
}
