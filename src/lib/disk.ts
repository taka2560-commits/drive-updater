// Display helpers for the drive list (PC のドライブ容量).
import type { DiskInfo } from '../types';

export type DiskLevel = 'ok' | 'warn' | 'critical';

const GB = 1024 ** 3;
/** Below this much free space a drive is "nearly full" whatever its size. */
export const LOW_FREE_BYTES = 10 * GB;

export const usedBytes = (d: Pick<DiskInfo, 'total' | 'free'>) => Math.max(0, d.total - d.free);
export const usedRatio = (d: Pick<DiskInfo, 'total' | 'free'>) => (d.total > 0 ? usedBytes(d) / d.total : 0);

/** 90 % used or under 10 GB free → critical; 80 % used → warn. */
export function diskLevel(d: Pick<DiskInfo, 'total' | 'free'>): DiskLevel {
  const r = usedRatio(d);
  if (r >= 0.9 || d.free < LOW_FREE_BYTES) return 'critical';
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

/** The drive in `disks` that a path is the root of, comparing case-insensitively without the trailing separator. */
export function diskForRoot(disks: DiskInfo[], p: string): DiskInfo | undefined {
  const norm = (s: string) => (s.length > 1 ? s.replace(/[\\/]+$/, '') : s).toUpperCase();
  return disks.find((d) => norm(d.root) === norm(p));
}
