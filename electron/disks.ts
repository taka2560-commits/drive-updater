// PC のドライブ容量: lists the drives with their size and free space for the disk-usage screen and sidebar.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { ipcMain } from 'electron';
import { diskFromStatfs, parseCimDisks, sortDisks, type Disk } from './diskParse';
import { createLimiter } from './limiter';

const CACHE_MS = 10_000;
/** Drive names/types come from PowerShell; re-ask that rarely and only re-read free space in between. */
const META_MS = 5 * 60_000;
const PS_TIMEOUT_MS = 8_000;
const STATFS_TIMEOUT_MS = 1_500;
/** A drive that didn't answer in time (offline network share) is left alone this long. */
const BACKOFF_MS = 5 * 60_000;

// Windows PowerShell 5.1 writes piped output in the OEM code page (CP932 on Japanese Windows), which
// mangles Japanese volume labels and can even break the JSON (a Shift-JIS trail byte 0x5C reads as "\").
// Switch its output to UTF-8 first and decode the bytes as UTF-8 ourselves.
const PS_COMMAND =
  '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; ' +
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
      { windowsHide: true, timeout: PS_TIMEOUT_MS, maxBuffer: 1024 * 1024, encoding: 'buffer' },
      (err, stdout) => resolve(err ? null : parseCimDisks(stdout.toString('utf8'), systemDrive())),
    );
  });
}

type Probe = { stats: fs.StatsFs } | 'error' | 'timeout';

/** At most one statfs per drive at a time: a timed-out call keeps a threadpool thread until it returns. */
const pending = new Map<string, Promise<fs.StatsFs | 'error'>>();
const backoffUntil = new Map<string, number>();

/**
 * statfs with a time limit. 'error' = the drive answered that it isn't there (unplugged, no medium);
 * 'timeout' = it didn't answer in time, so it is skipped for a while instead of piling up calls.
 */
export function probe(root: string): Promise<Probe> {
  const until = backoffUntil.get(root);
  if (until !== undefined && Date.now() < until) return Promise.resolve('timeout');
  let call = pending.get(root);
  if (!call) {
    call = fs.promises
      .statfs(root)
      .then(
        (s): fs.StatsFs | 'error' => {
          backoffUntil.delete(root);
          return s;
        },
        (): 'error' => 'error',
      )
      .finally(() => pending.delete(root));
    pending.set(root, call);
  }
  const running = call;
  return new Promise<Probe>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      backoffUntil.set(root, Date.now() + BACKOFF_MS);
      resolve('timeout');
    }, STATFS_TIMEOUT_MS);
    void running.then((r) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(r === 'error' ? 'error' : { stats: r });
    });
  });
}

const probeLimit = createLimiter(4);

/** Fallback when PowerShell is unavailable: probe C: … Z: directly (no labels or drive types). */
async function probeLetters(): Promise<Disk[]> {
  const sys = systemDrive();
  const letters = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const found = await Promise.all(
    letters.map((l) =>
      probeLimit(async () => {
        const id = `${l}:`;
        const p = await probe(`${id}\\`);
        return typeof p === 'object' ? diskFromStatfs(id, `${id}\\`, p.stats, id === sys) : null;
      }),
    ),
  );
  return sortDisks(found.filter((d): d is Disk => d !== null));
}

/** Fresh size / free numbers for drives we already know (cheap: one statfs each). */
export async function refreshNumbers(known: Disk[]): Promise<Disk[]> {
  const updated = await Promise.all(
    known.map(async (d) => {
      const p = await probe(d.root);
      if (p === 'timeout') return d; // slow or offline (network share): keep the last numbers
      const n = p === 'error' ? null : diskFromStatfs(d.id, d.root, p.stats, d.system);
      // It answered "not here" (an unplugged USB HDD / stick, an ejected disc): drop it.
      return n ? { ...d, total: n.total, free: n.free } : null;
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
  const p = await probe('/');
  const d = typeof p === 'object' ? diskFromStatfs('/', '/', p.stats, true) : null;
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
