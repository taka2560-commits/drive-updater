import { menuTargetsFor } from './selection';

/**
 * Start a native file drag (to Explorer, mail, CAD, …) from a row. Dragging a selected row
 * carries the whole selection. Browser preview has no native drag: nothing happens.
 */
export function startFileDrag(e: React.DragEvent, path: string, selected: Set<string> = new Set()) {
  const api = window.localUpdater;
  if (!api) return;
  e.preventDefault(); // Electron takes over with an OS drag session
  api.startDrag(menuTargetsFor(path, selected));
}
