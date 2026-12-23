// Display helpers for the drive list (PC のドライブ容量).
import type { DiskInfo } from '../types';

export type DiskLevel = 'ok' | 'warn' | 'critical';

const GB = 1024 ** 3;
/** Below this much free space a drive is "nearly full" whatever its size. */
export const LOW_FREE_BYTES = 10 * GB;

export const usedBytes = (d: Pick<DiskInfo, 'total' | 'free'>) => Math.max(0, d.total - d.free);
export const usedRatio = (d: Pick<DiskInfo, 'total' | 'free'>) => (d.total > 0 ? usedBytes(d) / d.total : 0);

/**
 * 90 % used → critical; 80 % used → warn. A fixed (local / system) drive is also critical under
 * 10 GB free whatever its size. Optical drives never warn: a disc is read-only and always "full", and
 * a small USB stick or share shouldn't be flagged just for being small.
 */
export function diskLevel(d: Pick<DiskInfo, 'total' | 'free'> & Partial<Pick<DiskInfo, 'kind' | 'system'>>): DiskLevel {
  if (d.kind === 'optical') return 'ok';
  const r = usedRatio(d);
  const fixed = d.system === true || d.kind === undefined || d.kind === 'local';
  if (r >= 0.9 || (fixed && d.free < LOW_FREE_BYTES)) return 'critical';
  if (r >= 0.8) return 'warn';
  return 'ok';
}

// "ok" is the theme's info blue, not the accent: Night's accent is the same yellow as --warning and
// Light's coral sits next to --danger, so an accent ring would read as a warning.
export const LEVEL_COLOR: Record<DiskLevel, string> = {
  ok: 'var(--info)',
  warn: 'var(--warning)',
  critical: 'var(--danger)',
};

export const KIND_LABEL: Record<DiskInfo['kind'], string> = {
  local: 'ローカル ディスク',
  removable: 'リムーバブル',
  network: 'ネットワーク',
  optical: '光学ドライブ',
  unknown: 'ドライブ',
};

/** Volume label, or what kind of drive it is when it has none. */
export const diskTitle = (d: DiskInfo) => d.label || KIND_LABEL[d.kind];

/** "78%" — whole percent, but never "100%" until it really is full, nor "0%" when something is used. */
export function usedPercentLabel(d: Pick<DiskInfo, 'total' | 'free'>): string {
  const p = usedRatio(d) * 100;
  if (p > 0 && p < 1) return '<1%';
  if (p > 99 && p < 100) return '99%';
  return `${Math.round(p)}%`;
}

/** Whether `p` is the top of a drive ("C:\\", "D:", "/"). */
export function isDriveRoot(p: string): boolean {
  return /^[A-Za-z]:[\\/]?$/.test(p) || p === '/';
}

/** Windows paths ignore case; "/home/a" and "/home/A" are different folders. */
const normRoot = (s: string) => {
  const t = s.length > 1 ? s.replace(/[\\/]+$/, '') : s;
  return /^([A-Za-z]:|\\\\)/.test(t) ? t.toUpperCase() : t;
};

/** Same drive / folder root, ignoring a trailing separator and, on Windows paths, case ("c:\\" = "C:"). */
export const sameRoot = (a: string, b: string) => normRoot(a) === normRoot(b);

/** The drive in `disks` that a path is the root of. */
export function diskForRoot(disks: DiskInfo[], p: string): DiskInfo | undefined {
  return disks.find((d) => sameRoot(d.root, p));
}
