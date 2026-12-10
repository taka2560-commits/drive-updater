// Shared drive list for the sidebar meter and the disk-usage screen: one fetch, one poll, every reader
// sees the same numbers (and a refresh after an analysis or a trash shows up everywhere at once).
import { useSyncExternalStore } from 'react';
import type { DiskInfo } from '../types';
import { sampleUsageApi } from './usageSample';

const POLL_MS = 60_000; // free space only; drive names are re-read every 5 min in the main process

interface DiskState {
  /** null until the first answer arrives. */
  disks: DiskInfo[] | null;
}

let state: DiskState = { disks: null };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let fetching = false;
/** A forced re-read asked for while another read was running: do it right after. */
let forceQueued = false;

function read(force: boolean): Promise<DiskInfo[]> {
  const api = window.localUpdater;
  return api?.listDisks ? api.listDisks(force) : sampleUsageApi.listDisks();
}

/** Re-read the drives; `force` bypasses the main process's short cache. */
export async function refreshDisks(force = false): Promise<void> {
  if (fetching) {
    if (force) forceQueued = true;
    return;
  }
  fetching = true;
  try {
    const disks = await read(force);
    state = { disks: Array.isArray(disks) ? disks : [] };
  } catch {
    state = { disks: state.disks ?? [] };
  } finally {
    fetching = false;
  }
  listeners.forEach((l) => l());
  if (forceQueued) {
    forceQueued = false;
    await refreshDisks(true);
  }
}

function onVisible() {
  if (!document.hidden) void refreshDisks();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    void refreshDisks();
    // Skip the poll while the window is hidden (tray); catch up as soon as it is shown again.
    timer = setInterval(() => {
      if (!document.hidden) void refreshDisks();
    }, POLL_MS);
    document.addEventListener('visibilitychange', onVisible);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      document.removeEventListener('visibilitychange', onVisible);
    }
  };
}

const snapshot = () => state;

/** The drives (null while loading). `refresh` re-reads them now, e.g. after freeing space. */
export function useDisks(): { disks: DiskInfo[] | null; refresh: () => Promise<void> } {
  const s = useSyncExternalStore(subscribe, snapshot);
  return { disks: s.disks, refresh: () => refreshDisks(true) };
}
