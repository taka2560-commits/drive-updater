// Press-and-hold on empty space opens the Midnight theme's round launcher.
import { useEffect, useRef } from 'react';

const HOLD_MS = 450;

/** Press-and-hold belongs to the empty space: never to a file (dragged out to other apps) or a control. */
const BUSY =
  'button, input, textarea, a, label, pre, article, [role="button"], [role="switch"], [draggable="true"], .lu-detail, .lu-overlay, .lu-menu, .lu-toasts';

function onEmptySpace(e: PointerEvent): boolean {
  const t = e.target as Element | null;
  if (e.button !== 0 || e.pointerType === 'touch' || !t?.closest('.lu-main') || t.closest(BUSY)) return false;
  // The scrollbar reports its scroll box as the target: holding that is scrolling.
  // (Text has no client size, so words people may want to select are left alone as well.)
  const r = t.getBoundingClientRect();
  return e.clientX <= r.left + t.clientLeft + t.clientWidth && e.clientY <= r.top + t.clientTop + t.clientHeight;
}

export interface LauncherPoint {
  x: number;
  y: number;
  /** Opened by holding: the button is still down, and letting go over an item picks it. */
  held?: boolean;
}

/** Listens for press-and-hold on empty space and reports where to open. */
export function useHoldToLaunch(onOpen: (p: LauncherPoint) => void, enabled: boolean) {
  const open = useRef(onOpen);
  useEffect(() => {
    open.current = onOpen;
  });
  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;
    let from: { x: number; y: number } | null = null;
    const stop = () => {
      window.clearTimeout(timer);
      from = null;
    };
    const down = (e: PointerEvent) => {
      stop();
      if (!onEmptySpace(e)) return;
      const p = { x: e.clientX, y: e.clientY };
      from = p;
      timer = window.setTimeout(() => {
        from = null;
        open.current({ ...p, held: true });
      }, HOLD_MS);
    };
    const move = (e: PointerEvent) => {
      if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 10) stop();
    };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
    };
  }, [enabled]);
}
