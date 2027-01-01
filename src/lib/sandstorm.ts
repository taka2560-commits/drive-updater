import { parseMotion } from './motion';
import type { ThemeName } from '../theme/tokens';

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
/** The theme waiting for the static to cover the window; a quicker second click replaces it. */
let pending: (() => void) | null = null;
let running = false;

/**
 * Switch the theme, with a burst of TV static in between when Midnight is one of the two and motion
 * is at すべて. `swap` always runs, whatever happens to the effect.
 */
export async function swapTheme(from: ThemeName, to: ThemeName, swap: () => void) {
  if (pending) {
    pending = swap;
    return;
  }
  const level = parseMotion(document.documentElement.dataset.motion ?? null);
  if (from === to || level !== 'full' || running || (from !== 'midnight' && to !== 'midnight')) {
    swap();
    return;
  }
  running = true;
  pending = swap;
  const reveal = () => {
    const next = pending;
    pending = null;
    next?.();
  };
  const canvas = document.createElement('canvas');
  canvas.width = 210;
  canvas.height = 130;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:900;image-rendering:pixelated;pointer-events:none';
  try {
    const g = canvas.getContext('2d');
    if (!g) return;
    document.body.append(canvas);
    const im = g.createImageData(canvas.width, canvas.height);
    for (let k = 0; k < 7; k++) {
      for (let i = 0; i < im.data.length; i += 4) {
        const v = Math.random() * 200;
        const line = (Math.floor(i / 4 / canvas.width) + k * 17) % 60 < 7;
        im.data[i] = v;
        im.data[i + 1] = line ? v + 55 : v;
        im.data[i + 2] = line ? 0 : v;
        im.data[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      if (k === 2) reveal();
      await wait(34);
    }
  } finally {
    canvas.remove();
    running = false;
    reveal();
  }
}
