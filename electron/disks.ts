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

type Answer = { stats: fs.StatsFs } | 'gone' | 'error';
type Probe = Answer | 'timeout';

/** "There is no such drive", as opposed to one that is there but can't be read right now. */
const GONE_CODES = new Set(['ENOENT', 'ENODEV', 'ENXIO']);

/** At most one statfs per drive at a time: a timed-out call keeps a threadpool thread until it returns. */
const pending = new Map<string, Promise<Answer>>();
const backoffUntil = new Map<string, number>();
/** What each drive last said, including answers that came after the time limit. */
const lastAnswer = new Map<string, Answer>();

/** Forget earlier timeouts and answers, so every drive is really asked again. */
export function resetProbes() {
  backoffUntil.clear();
  lastAnswer.clear();
}

function ask(root: string): Promise<Answer> {
  let call = pending.get(root);
  if (!call) {
    call = fs.promises
      .statfs(root)
      .then(
        (stats): Answer => ({ stats }),
        (e: NodeJS.ErrnoException): Answer => (GONE_CODES.has(e?.code ?? '') ? 'gone' : 'error'),
      )
      .then((answer) => {
        pending.delete(root);
        lastAnswer.set(root, answer);
        // A definite answer, even a late one, ends the back-off; a failing share keeps it.
        if (answer !== 'error') backoffUntil.delete(root);
        return answer;
      });
    pending.set(root, call);
  }
  return call;
}

/** statfs with a time limit. A drive that doesn't answer in time is skipped for a while. */
export function probe(root: string): Promise<Probe> {
  const until = backoffUntil.get(root);
  if (until !== undefined && Date.now() < until) return Promise.resolve('timeout');
  return new Promise<Probe>((resolve) => {
    const timer = setTimeout(() => {
      backoffUntil.set(root, Date.now() + BACKOFF_MS);
      resolve('timeout');
    }, STATFS_TIMEOUT_MS);
    void ask(root).then((answer) => {
      clearTimeout(timer);
      resolve(answer);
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
      if (typeof p === 'object') {
        const n = diskFromStatfs(d.id, d.root, p.stats, d.system);
        return n ? { ...d, total: n.total, free: n.free } : null;
      }
      // Too slow this time: go by what it last said, which may have arrived after the limit.
      const answer = p === 'timeout' ? lastAnswer.get(d.root) : p;
      // Unplugged: drop it. An ejected disc or card reports assorted errors, so any failure counts
      // there; a fixed or network drive that is merely unreadable keeps its last numbers.
      const gone = answer === 'gone' || (answer === 'error' && (d.kind === 'removable' || d.kind === 'optical'));
      return gone ? null : d;
    }),
  );
  return updated.filter((d): d is Disk => d !== null);
}

async function readDisks(): Promise<Disk[]> {
  if (process.platform === 'win32') {
    if (meta && Date.now() - meta.at < META_MS) {
      const known = meta;
      const fresh = await refreshNumbers(known.disks);
      // Remember the new numbers, but keep missing drives so a re-plugged one comes back.
      known.disks = known.disks.map((d) => fresh.find((f) => f.id === d.id) ?? d);
      return fresh;
    }
    const viaPs = await powershellDisks();
    lastAnswer.clear(); // the new list is the truth now, not what a drive said before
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
  if (force) {
    meta = null;
    resetProbes();
  }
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
