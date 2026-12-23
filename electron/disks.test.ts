import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }));
const { execFile } = vi.hoisted(() => ({ execFile: vi.fn() }));
vi.mock('node:child_process', () => ({ execFile, default: { execFile } }));

import { listDisks, probe, refreshNumbers, resetProbes } from './disks';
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

const failure = (code: string) => Object.assign(new Error(code), { code });
const mockStatfs = (f: () => Promise<fs.StatsFs>) =>
  vi.spyOn(fs.promises, 'statfs').mockImplementation(f as unknown as typeof fs.promises.statfs);
const after = <T,>(ms: number, f: () => Promise<T>) => new Promise<void>((r) => setTimeout(r, ms)).then(f);

describe('refreshing drive numbers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetProbes();
  });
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

  it('keeps a connected drive that merely fails to answer, but drops an ejected disc or card', async () => {
    mockStatfs(() => Promise.reject(failure('EACCES')));
    const out = await refreshNumbers([disk('G:', 'network'), disk('H:', 'local'), disk('I:', 'removable'), disk('J:', 'optical')]);
    expect(out.map((d) => d.id)).toEqual(['G:', 'H:']);
  });

  it('drops a drive whose "not here" came after the time limit', async () => {
    mockStatfs(() => after(3_000, () => Promise.reject(failure('ENOENT'))));
    const poll = async () => {
      const run = refreshNumbers([disk('K:', 'removable')]);
      await vi.advanceTimersByTimeAsync(60_000);
      return (await run).length;
    };
    expect(await poll()).toBe(1); // not known yet
    expect(await poll()).toBe(0);
    expect(await poll()).toBe(0); // and it stays gone
  });
});

describe('listDisks on Windows', () => {
  const realPlatform = process.platform;
  let shares: { DeviceID: string; DriveType: number }[] = [];
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(process, 'platform', { value: 'win32' });
    execFile.mockImplementation((_f: string, _a: string[], _o: unknown, cb: (e: null, out: Buffer) => void) => {
      cb(null, Buffer.from(JSON.stringify(shares.map((s) => ({ ...s, VolumeName: '', FileSystem: 'NTFS', Size: 100, FreeSpace: 50 })))));
    });
  });
  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: realPlatform });
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const poll = async (force = false) => {
    await vi.advanceTimersByTimeAsync(20_000); // past the short cache
    const run = listDisks(force);
    await vi.advanceTimersByTimeAsync(5_000);
    return (await run).map((d) => `${d.id}${d.free}`);
  };

  it('drops an unplugged drive and shows it again once it is back', async () => {
    shares = [{ DeviceID: 'L:', DriveType: 3 }];
    let plugged = true;
    mockStatfs(() => (plugged ? Promise.resolve(stats(100, 40)) : Promise.reject(failure('ENOENT'))));
    expect(await poll(true)).toEqual(['L:50']);
    expect(await poll()).toEqual(['L:40']);
    plugged = false;
    expect(await poll()).toEqual([]);
    plugged = true;
    expect(await poll()).toEqual(['L:40']);
  });

  it('keeps the latest numbers of a drive that stops answering, and asks it again after a forced refresh', async () => {
    shares = [{ DeviceID: 'M:', DriveType: 4 }];
    let mode: 'up' | 'down' = 'up';
    let free = 40;
    mockStatfs(() => (mode === 'up' ? Promise.resolve(stats(100, free)) : after(3_000, () => Promise.reject(failure('EIO')))));
    await poll(true);
    expect(await poll()).toEqual(['M:40']);
    mode = 'down';
    expect(await poll()).toEqual(['M:40']);
    mode = 'up';
    free = 10;
    expect(await poll()).toEqual(['M:40']); // still backing off
    await poll(true); // the screen is opened again
    expect(await poll()).toEqual(['M:10']);
  });
});
