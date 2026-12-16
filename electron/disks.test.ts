import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }));

import { probe, refreshNumbers } from './disks';
import type { Disk } from './diskParse';

const stats = (blocks: number, bavail: number) => ({ bsize: 1, blocks, bavail }) as unknown as fs.StatsFs;
const disk = (id: string, kind: Disk['kind'] = 'local'): Disk => ({
  id,
  root: `${id}\\`,
  label: '',
  kind,
  fileSystem: 'NTFS',
  total: 100,
  free: 50,
  system: false,
});

describe('refreshing drive numbers', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('updates numbers, drops a drive that answers "not here" whatever its kind, keeps a slow one', async () => {
    const never = new Promise<fs.StatsFs>(() => {});
    vi.spyOn(fs.promises, 'statfs').mockImplementation(((root: string) => {
      if (root === 'C:\\') return Promise.resolve(stats(200, 20));
      if (root === 'F:\\') return Promise.reject(Object.assign(new Error('gone'), { code: 'ENOENT' }));
      return never; // Z: an offline share
    }) as typeof fs.promises.statfs);
    const run = refreshNumbers([disk('C:'), disk('F:', 'local'), disk('Z:', 'network')]);
    await vi.advanceTimersByTimeAsync(2_000);
    const out = await run;
    expect(out.map((d) => [d.id, d.total, d.free])).toEqual([
      ['C:', 200, 20],
      ['Z:', 100, 50],
    ]);
  });

  it('does not pile up calls on a drive that keeps timing out', async () => {
    const statfs = vi.spyOn(fs.promises, 'statfs').mockImplementation(
      (() => new Promise<fs.StatsFs>(() => {})) as unknown as typeof fs.promises.statfs,
    );
    const first = probe('Y:\\');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await first).toBe('timeout');
    // Within the back-off nothing new is sent; the stuck call is still the only one.
    expect(await probe('Y:\\')).toBe('timeout');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await probe('Y:\\')).toBe('timeout');
    expect(statfs).toHaveBeenCalledTimes(1);
  });
});
