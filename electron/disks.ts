// PC のドライブ容量: lists the drives with their size and free space for the disk-usage screen and sidebar.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { ipcMain } from 'electron';
import { diskFromStatfs, parseCimDisks, sortDisks, type Disk } from './diskParse';

const CACHE_MS = 10_000;
/** Drive names/types come from PowerShell; re-ask that rarely and only re-read free space in between. */
const META_MS = 5 * 60_000;
const PS_TIMEOUT_MS = 8_000;
const STATFS_TIMEOUT_MS = 1_500;

const PS_COMMAND =
  'Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID,DriveType,VolumeName,FileSystem,Size,FreeSpace | ConvertTo-Json -Compress';

let cache: { at: number; disks: Disk[] } | null = null;
let meta: { at: number; disks: Disk[] } | null = null;
let inFlight: Promise<Disk[]> | null = null;

function systemDrive() {
  return (process.env.SystemDrive || 'C:').toUpperCase();
}

function powershellDisks(): Promise<Disk[] | null> {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', PS_COMMAND],
      { windowsHide: true, timeout: PS_TIMEOUT_MS, maxBuffer: 1024 * 1024 },
      (err, stdout) => resolve(err ? null : parseCimDisks(String(stdout), systemDrive())),
    );
  });
}

/** statfs with a time limit: a disconnected network drive can otherwise hang for a long time. */
function statfsWithin(root: string): Promise<fs.StatsFs | null> {
  return Promise.race([
    fs.promises.statfs(root).catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), STATFS_TIMEOUT_MS)),
  ]);
}

/** Fallback when PowerShell is unavailable: probe C: … Z: directly (no labels or drive types). */
async function probeLetters(): Promise<Disk[]> {
  const sys = systemDrive();
  const letters = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const found = await Promise.all(
    letters.map(async (l) => {
      const id = `${l}:`;
      const s = await statfsWithin(`${id}\\`);
      return s ? diskFromStatfs(id, `${id}\\`, s, id === sys) : null;
    }),
  );
  return sortDisks(found.filter((d): d is Disk => d !== null));
}

/** Fresh size / free numbers for drives we already know (cheap: one statfs each). */
async function refreshNumbers(known: Disk[]): Promise<Disk[]> {
  const updated = await Promise.all(
    known.map(async (d) => {
      const s = await statfsWithin(d.root);
      const n = s ? diskFromStatfs(d.id, d.root, s, d.system) : null;
      if (n) return { ...d, total: n.total, free: n.free };
      // A pulled USB stick / ejected disc is gone; a slow network drive keeps its last numbers.
      return d.kind === 'removable' || d.kind === 'optical' ? null : d;
    }),
  );
  return updated.filter((d): d is Disk => d !== null);
}

async function readDisks(): Promise<Disk[]> {
  if (process.platform === 'win32') {
    if (meta && Date.now() - meta.at < META_MS) return refreshNumbers(meta.disks);
    const viaPs = await powershellDisks();
    const disks = viaPs && viaPs.length > 0 ? viaPs : await probeLetters();
    meta = { at: Date.now(), disks };
    return disks;
  }
  const s = await statfsWithin('/');
  const d = s ? diskFromStatfs('/', '/', s, true) : null;
  return d ? [{ ...d, kind: 'local' }] : [];
}

/**
 * `force` re-reads everything (drive list included): used when the disk-usage screen opens and after
 * freeing space, so the numbers move at once and a newly plugged-in drive shows up.
 */
export function listDisks(force = false): Promise<Disk[]> {
  if (force) meta = null;
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache.disks);
  inFlight ??= readDisks()
    .then((disks) => {
      cache = { at: Date.now(), disks };
      return disks;
    })
    .catch(() => [])
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export function registerDiskIpc() {
  ipcMain.handle('list-disks', (_e, force?: unknown) => listDisks(force === true));
}
