// Rows slide to their new places after a sort, a filter or a delete (Midnight theme only).
// captureRows() right before the change, slideRows() once the new order is on the page.
import { motionLevel, play } from './motion';

const SCROLLER = '[data-flip]';
const ROW = '[data-path]';
/** A snapshot older than this belongs to something else (e.g. a delete that failed). */
const MAX_AGE = 3000;

let snapshot: { tops: Map<string, number>; at: number } | null = null;

function visibleRows(box: Element): { path: string; top: number; el: HTMLElement }[] {
  const view = box.getBoundingClientRect();
  const out: { path: string; top: number; el: HTMLElement }[] = [];
  for (const el of box.querySelectorAll<HTMLElement>(ROW)) {
    const r = el.getBoundingClientRect();
    if (r.bottom < view.top) continue;
    if (r.top > view.bottom) break; // rows are in order, so the rest is below too
    out.push({ path: el.dataset.path ?? '', top: r.top, el });
  }
  return out;
}

export function captureRows() {
  snapshot = null;
  const box = document.querySelector(SCROLLER);
  if (!box || motionLevel() === 0) return;
  snapshot = { tops: new Map(visibleRows(box).map((r) => [r.path, r.top])), at: performance.now() };
}

export function slideRows() {
  const from = snapshot;
  snapshot = null;
  const box = document.querySelector(SCROLLER);
  if (!box || !from || performance.now() - from.at > MAX_AGE) return;
  for (const r of visibleRows(box)) {
    const was = from.tops.get(r.path);
    if (was === undefined || Math.abs(was - r.top) < 1) continue;
    play(r.el, [{ translate: `0 ${was - r.top}px` }, { translate: '0 0' }], 260);
  }
}
