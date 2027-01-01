import type { FileEntry } from '../types';

type Seen = Pick<FileEntry, 'path' | 'name' | 'isDir' | 'modifiedAt' | 'createdAt'>;

export interface Arrival {
  path: string;
  name: string;
  /** Not in the previous list at all (as opposed to changed). */
  isNew: boolean;
}

/** File clocks and ours may differ a little (network drives round to 2 seconds). */
const SLACK = 3000;

/**
 * Files that appeared or changed between two scans. Having a new path isn't enough: adding a folder
 * or turning on "include sub-folders" brings in plenty of old files, and those haven't just arrived.
 */
export function findArrivals(prev: readonly Seen[], next: readonly Seen[], prevScanAt: number): Arrival[] {
  if (prev.length === 0) return [];
  const since = prevScanAt - SLACK;
  const fresh = next.filter((f) => !f.isDir && Math.max(f.modifiedAt, f.createdAt) >= since);
  if (fresh.length === 0) return [];
  const before = new Map(prev.map((f) => [f.path, f.modifiedAt]));
  return fresh
    .filter((f) => before.get(f.path) !== f.modifiedAt)
    .map((f) => ({ path: f.path, name: f.name, isNew: !before.has(f.path) }));
}

export function arrivalText(a: readonly Arrival[]): string {
  if (a.length === 0) return '新しい更新はありません';
  if (a.length > 1) return `${a.length} 件の更新が届きました`;
  return a[0].isNew ? `${a[0].name} が増えました` : `${a[0].name} が更新されました`;
}
