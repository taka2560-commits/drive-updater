import { describe, expect, it } from 'vitest';
import { diskForRoot, diskLevel, diskTitle, isDriveRoot, usedPercentLabel } from './disk';
import type { DiskInfo } from '../types';

const GB = 1024 ** 3;
const disk = (total: number, free: number, extra: Partial<DiskInfo> = {}): DiskInfo => ({
  id: 'C:',
  root: 'C:\\',
  label: '',
  kind: 'local',
  fileSystem: 'NTFS',
  total,
  free,
  system: true,
  ...extra,
});

describe('diskLevel', () => {
  it('is ok below 80 % used with plenty free', () => {
    expect(diskLevel(disk(1000 * GB, 201 * GB))).toBe('ok');
  });
  it('warns from 80 % used', () => {
    expect(diskLevel(disk(1000 * GB, 200 * GB))).toBe('warn');
    expect(diskLevel(disk(1000 * GB, 101 * GB))).toBe('warn');
  });
  it('is critical from 90 % used', () => {
    expect(diskLevel(disk(1000 * GB, 100 * GB))).toBe('critical');
  });
  it('is critical under 10 GB free even on a small, mostly empty drive', () => {
    expect(diskLevel(disk(16 * GB, 9.9 * GB))).toBe('critical');
    expect(diskLevel(disk(64 * GB, 10 * GB))).toBe('warn');
  });
});

describe('labels', () => {
  it('rounds the percentage without claiming full or empty too early', () => {
    expect(usedPercentLabel(disk(100, 22))).toBe('78%');
    expect(usedPercentLabel(disk(1000, 999.5))).toBe('<1%');
    expect(usedPercentLabel(disk(1000, 0.5))).toBe('99%');
    expect(usedPercentLabel(disk(100, 0))).toBe('100%');
    expect(usedPercentLabel(disk(100, 100))).toBe('0%');
  });
  it('falls back to the drive kind when there is no volume label', () => {
    expect(diskTitle(disk(1, 1, { label: 'Windows' }))).toBe('Windows');
    expect(diskTitle(disk(1, 1, { kind: 'removable' }))).toBe('リムーバブル');
  });
});

describe('drive roots', () => {
  it('recognises drive tops only', () => {
    expect(isDriveRoot('C:\\')).toBe(true);
    expect(isDriveRoot('d:')).toBe(true);
    expect(isDriveRoot('/')).toBe(true);
    expect(isDriveRoot('C:\\Users')).toBe(false);
  });
  it('finds the disk for a root regardless of case and trailing separator', () => {
    const list = [disk(1, 1), disk(1, 1, { id: 'D:', root: 'D:\\' })];
    expect(diskForRoot(list, 'd:')?.id).toBe('D:');
    expect(diskForRoot(list, 'C:\\')?.id).toBe('C:');
    expect(diskForRoot(list, 'C:\\Users')).toBeUndefined();
    expect(diskForRoot([disk(1, 1, { id: '/', root: '/' })], '/')?.id).toBe('/');
  });
});
