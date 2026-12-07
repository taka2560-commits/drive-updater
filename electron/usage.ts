// 容量分析: フォルダ（ドライブ全体も可）を走査し、フォルダごとのサイズ・件数・拡張子の内訳を集計する。
// 結果は userData/usage に圧縮保存し、次回は再走査せずに即表示できるようにする。
// 再分析の前の結果は *.prev に残し、フォルダごとの増減を表示する。
import { app, ipcMain, type WebContents } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createLimiter } from './limiter';
import { readGzipJson, writeGzipJson } from './gzipJson';
import {
  type BigFile,
  type DupGroup,
  type Node,
  type Packed,
  childDeltas,
  dupsUnder,
  filesUnder,
  findNode,
  isUnder,
  keepTop,
  newNode,
  pack,
  removePath,
  sameSizeGroups,
  subtreeExts,
  sumUp,
  trimTop,
  unpack,
  wastedBytes,
} from './usageTree';

interface Analysis {
  root: string;
  scannedAt: number;
  inaccessible: number;
  tree: Node;
  largest: BigFile[];
  /** Big files not modified for a year. */
  stale: BigFile[];
  /** Same-size files (≥ DUP_MIN_BYTES): the only possible duplicates. Missing in v2.2 analyses. */
  dupCandidates?: DupGroup[];
  /** Confirmed duplicates (same content), once checked. */
  dups?: DupGroup[];
  dupsCheckedAt?: number;
}

type Saved = Omit<Analysis, 'tree'> & { tree: Packed };

export interface UsageSummary {
  root: string;
  scannedAt: number;
  bytes: number;
  files: number;
}

const LARGEST_KEEP = 500;
const STALE_KEEP = 200;
const STALE_AGE_MS = 365 * 86_400_000;
const DUP_MIN_BYTES = 1024 * 1024;
const HEAD_BYTES = 64 * 1024;
const SAVED_MAX = 5;
const DIR_WORKERS = 8;

const usageDir = () => path.join(app.getPath('userData'), 'usage');
const indexFile = () => path.join(usageDir(), 'index.json');
const baseFor = (root: string) =>
  path.join(usageDir(), crypto.createHash('sha1').update(root).digest('hex').slice(0, 16));
const fileFor = (root: string) => baseFor(root) + '.json.gz';
const prevFileFor = (root: string) => baseFor(root) + '.prev.json.gz';

// --- 走査 ---------------------------------------------------------------

interface Job {
  root: string;
  phase: 'scan' | 'dups';
  canceled: boolean;
  files: number;
  bytes: number;
  dirs: number;
  total: number; // dups: number of files to check
  inaccessible: number;
  current: string;
  largest: BigFile[];
  stale: BigFile[];
  bySize: Map<number, string[]>;
}

const newJob = (root: string, phase: Job['phase']): Job => ({
  root,
  phase,
  canceled: false,
  files: 0,
  bytes: 0,
  dirs: 0,
  total: 0,
  inaccessible: 0,
  current: root,
  largest: [],
  stale: [],
  bySize: new Map(),
});

function progressOf(job: Job) {
  return {
    root: job.root,
    phase: job.phase,
    files: job.files,
    bytes: job.bytes,
    dirs: job.dirs,
    total: job.total,
    current: job.current,
  };
}

/** Breadth-first with a few directory workers, so a whole drive never piles up pending work. */
async function walk(rootPath: string, job: Job): Promise<Node> {
  const limit = createLimiter(32);
  const root = newNode(rootPath);
  const queue: { dir: string; node: Node }[] = [{ dir: rootPath, node: root }];
  const staleBefore = Date.now() - STALE_AGE_MS;

  const processDir = async ({ dir, node }: { dir: string; node: Node }) => {
    if (job.canceled) return;
    job.current = dir;
    let entries: fs.Dirent[];
    try {
      entries = await limit(() => fs.promises.readdir(dir, { withFileTypes: true }));
    } catch {
      job.inaccessible++;
      return;
    }
    await Promise.all(
      entries.map(async (d) => {
        if (job.canceled || d.isSymbolicLink()) return; // シンボリックリンク/ジャンクションは辿らない
        const full = path.join(dir, d.name);
        if (d.isDirectory()) {
          const child = newNode(d.name);
          node.kids.push(child);
          job.dirs++;
          queue.push({ dir: full, node: child });
          return;
        }
        if (!d.isFile()) return;
        let st: fs.Stats;
        try {
          st = await limit(() => fs.promises.stat(full));
        } catch {
          return; // 使用中のシステムファイルなど
        }
        const ext = path.extname(d.name).slice(1).toLowerCase();
        const o = (node.own[ext] ??= [0, 0]);
        o[0]++;
        o[1] += st.size;
        job.files++;
        job.bytes += st.size;
        const f = { path: full, bytes: st.size, modifiedAt: st.mtimeMs };
        keepTop(job.largest, f, LARGEST_KEEP);
        if (st.mtimeMs < staleBefore) keepTop(job.stale, f, STALE_KEEP);
        if (st.size >= DUP_MIN_BYTES) {
          const same = job.bySize.get(st.size);
          if (same) same.push(full);
          else job.bySize.set(st.size, [full]);
        }
      }),
    );
  };

  await new Promise<void>((resolve) => {
    let active = 0;
    const pump = () => {
      while (!job.canceled && active < DIR_WORKERS && queue.length > 0) {
        const task = queue.pop()!;
        active++;
        processDir(task).finally(() => {
          active--;
          pump();
        });
      }
      if (active === 0 && (queue.length === 0 || job.canceled)) resolve();
    };
    pump();
  });

  sumUp(root);
  return root;
}

// --- 重複の確認 -------------------------------------------------------------

/** SHA-1 of the first `limit` bytes (or the whole file), or null when it can't be read. */
function hashFile(p: string, job: Job, limit?: number): Promise<string | null> {
  return new Promise((resolve) => {
    const h = crypto.createHash('sha1');
    const stream = fs.createReadStream(p, limit ? { start: 0, end: limit - 1 } : undefined);
    stream.on('data', (chunk) => {
      if (job.canceled) {
        stream.destroy();
        resolve(null);
        return;
      }
      job.bytes += chunk.length;
      h.update(chunk);
    });
    stream.on('error', () => resolve(null));
    stream.on('end', () => resolve(h.digest('hex')));
  });
}

/** Split `paths` by content hash (head only, or whole file); keep groups that still have 2+. */
async function splitByHash(paths: string[], job: Job, run: <T>(fn: () => Promise<T>) => Promise<T>, head?: number) {
  const by = new Map<string, string[]>();
  await Promise.all(
    paths.map((p) =>
      run(async () => {
        if (job.canceled) return;
        job.current = p;
        const hash = await hashFile(p, job, head);
        if (head) job.files++;
        if (!hash) return;
        const list = by.get(hash);
        if (list) list.push(p);
        else by.set(hash, [p]);
      }),
    ),
  );
  return [...by.values()].filter((g) => g.length > 1);
}

/** Same size → same first 64 KB → same full content. Files changed since the scan are skipped. */
async function findDuplicates(candidates: DupGroup[], job: Job): Promise<DupGroup[]> {
  const run = createLimiter(4);
  job.total = candidates.reduce((s, g) => s + g.paths.length, 0);
  const out: DupGroup[] = [];
  await Promise.all(
    candidates.map(async (g) => {
      const stillSame = (
        await Promise.all(
          g.paths.map((p) =>
            run(() =>
              fs.promises
                .stat(p)
                .then((st) => (st.size === g.bytes ? p : null))
                .catch(() => null),
            ),
          ),
        )
      ).filter((p): p is string => p !== null);
      job.files += g.paths.length - stillSame.length; // changed/removed since the scan: counted as done
      if (stillSame.length < 2 || job.canceled) {
        job.files += stillSame.length;
        return;
      }
      for (const headGroup of await splitByHash(stillSame, job, run, HEAD_BYTES)) {
        if (g.bytes <= HEAD_BYTES) {
          out.push({ bytes: g.bytes, paths: headGroup });
          continue;
        }
        for (const full of await splitByHash(headGroup, job, run)) out.push({ bytes: g.bytes, paths: full.sort() });
      }
    }),
  );
  return out.sort((a, b) => wastedBytes(b) - wastedBytes(a));
}

// --- 保存 / 読み込み ------------------------------------------------------

function readIndex(): UsageSummary[] {
  try {
    return JSON.parse(fs.readFileSync(indexFile(), 'utf8')) as UsageSummary[];
  } catch {
    return [];
  }
}

const toSaved = (a: Analysis): Saved => ({ ...a, tree: pack(a.tree) });

/** `fresh`: a new analysis — keep the one it replaces as *.prev for the change column. */
async function save(a: Analysis, fresh: boolean) {
  await fs.promises.mkdir(usageDir(), { recursive: true });
  if (fresh) await fs.promises.rename(fileFor(a.root), prevFileFor(a.root)).catch(() => {});
  await writeGzipJson(fileFor(a.root), toSaved(a));

  const entry: UsageSummary = { root: a.root, scannedAt: a.scannedAt, bytes: a.tree.bytes, files: a.tree.files };
  const index = [entry, ...readIndex().filter((e) => e.root !== a.root)];
  for (const old of index.splice(SAVED_MAX)) {
    await fs.promises.rm(fileFor(old.root), { force: true });
    await fs.promises.rm(prevFileFor(old.root), { force: true });
  }
  await fs.promises.writeFile(indexFile(), JSON.stringify(index));
}

async function loadFile(file: string): Promise<Analysis | null> {
  const data = await readGzipJson<Saved>(file);
  if (!data?.tree) return null;
  try {
    const tree = unpack(data.tree);
    sumUp(tree);
    return { ...data, largest: data.largest ?? [], stale: data.stale ?? [], tree };
  } catch {
    return null;
  }
}

// Keep only the most recent analysis (and its previous one) in memory.
let cached: Analysis | null = null;
let cachedPrev: { root: string; a: Analysis | null } | null = null;

async function getAnalysis(root: string): Promise<Analysis | null> {
  if (cached?.root === root) return cached;
  const a = await loadFile(fileFor(root));
  if (a) cached = a;
  return a;
}

async function getPrevious(root: string): Promise<Analysis | null> {
  if (cachedPrev?.root === root) return cachedPrev.a;
  const a = await loadFile(prevFileFor(root));
  cachedPrev = { root, a };
  return a;
}

// --- 問い合わせ -----------------------------------------------------------

function nodeView(a: Analysis, prev: Analysis | null, target: string) {
  const n = findNode(a.tree, a.root, target);
  if (!n) return null;
  const before = prev ? findNode(prev.tree, prev.root, target) : null;
  const deltas = childDeltas(n, before);

  const allDups = a.dups ? dupsUnder(a.dups, target, Infinity) : null;
  const candidateFiles = (a.dupCandidates ?? [])
    .filter((g) => g.paths.some((p) => isUnder(target, p)))
    .reduce((s, g) => s + g.paths.length, 0);

  return {
    root: a.root,
    scannedAt: a.scannedAt,
    inaccessible: a.inaccessible,
    path: target,
    name: n === a.tree ? a.root : n.name,
    bytes: n.bytes,
    files: n.files,
    dirs: n.dirs,
    children: [...n.kids]
      .sort((x, y) => y.bytes - x.bytes)
      .map((k) => ({
        name: k.name,
        path: path.join(target, k.name),
        bytes: k.bytes,
        files: k.files,
        dirs: k.dirs,
        delta: deltas.get(k.name) ?? null,
      })),
    exts: subtreeExts(n),
    largest: filesUnder(a.largest, target, 50),
    stale: filesUnder(a.stale, target, 50),
    prevScannedAt: before && prev ? prev.scannedAt : null,
    delta: before ? n.bytes - before.bytes : null,
    dups: allDups ? allDups.slice(0, 50) : null,
    dupsWasted: allDups ? allDups.reduce((s, g) => s + wastedBytes(g), 0) : 0,
    dupsCheckedAt: a.dupsCheckedAt ?? null,
    dupCandidateFiles: a.dupCandidates ? candidateFiles : null,
  };
}

// --- IPC ------------------------------------------------------------------

let running: Job | null = null;

function startReporting(job: Job, sender: WebContents) {
  const report = (done = false) => {
    if (!sender.isDestroyed()) sender.send('usage-progress', { ...progressOf(job), done });
  };
  const timer = setInterval(() => report(), 250);
  return () => {
    clearInterval(timer);
    if (running === job) running = null;
    report(true);
  };
}

export function registerUsageIpc() {
  ipcMain.handle('usage-analyze', async (e, rootArg: string) => {
    if (typeof rootArg !== 'string' || !rootArg) return { error: 'invalid' };
    const root = path.resolve(rootArg);
    try {
      if (!(await fs.promises.stat(root)).isDirectory()) return { error: 'not-a-folder' };
    } catch {
      return { error: 'not-found' };
    }
    if (running) running.canceled = true;
    const job = newJob(root, 'scan');
    running = job;
    const finish = startReporting(job, e.sender);
    try {
      const tree = await walk(root, job);
      if (job.canceled) return { canceled: true };
      trimTop(job.largest, LARGEST_KEEP);
      trimTop(job.stale, STALE_KEEP);
      const analysis: Analysis = {
        root,
        scannedAt: Date.now(),
        inaccessible: job.inaccessible,
        tree,
        largest: job.largest,
        stale: job.stale,
        dupCandidates: sameSizeGroups(job.bySize),
      };
      // The analysis being replaced becomes "previous" (also when saving fails below).
      if (cached?.root === root) cachedPrev = { root, a: cached };
      else cachedPrev = null;
      cached = analysis;
      await save(analysis, true).catch(() => {}); // 保存に失敗しても今回の結果は表示できる
      return { ok: true, root, scannedAt: analysis.scannedAt };
    } finally {
      finish();
    }
  });

  // Compare the same-size files of a saved analysis by content.
  ipcMain.handle('usage-dups', async (e, rootArg: string) => {
    if (typeof rootArg !== 'string') return { error: 'invalid' };
    const root = path.resolve(rootArg);
    if (running) return { error: 'busy' };
    const a = await getAnalysis(root);
    if (!a?.dupCandidates) return { error: 'reanalyze' };
    const job = newJob(root, 'dups');
    running = job;
    const finish = startReporting(job, e.sender);
    try {
      const dups = await findDuplicates(a.dupCandidates, job);
      if (job.canceled) return { canceled: true };
      a.dups = dups;
      a.dupsCheckedAt = Date.now();
      await save(a, false).catch(() => {});
      return { ok: true, root, scannedAt: a.scannedAt };
    } finally {
      finish();
    }
  });

  // Lets the screen pick up an analysis that kept running while it was closed.
  ipcMain.handle('usage-status', () => (running ? progressOf(running) : null));

  ipcMain.handle('usage-cancel', () => {
    if (running) running.canceled = true;
  });

  ipcMain.handle('usage-node', async (_e, rootArg: string, target: string) => {
    if (typeof rootArg !== 'string' || typeof target !== 'string') return null;
    const root = path.resolve(rootArg);
    const a = await getAnalysis(root);
    if (!a) return null;
    return nodeView(a, await getPrevious(root), path.resolve(target));
  });

  // A file/folder was moved to the trash from this screen: update the saved result in place.
  ipcMain.handle('usage-remove', async (_e, rootArg: string, target: string, isDir: boolean, bytes: number) => {
    if (typeof rootArg !== 'string' || typeof target !== 'string') return false;
    const root = path.resolve(rootArg);
    const a = await getAnalysis(root);
    if (!a || running?.root === root) return false;
    const abs = path.resolve(target);
    const ext = isDir ? '' : path.extname(abs).slice(1).toLowerCase();
    if (!removePath(a, abs, isDir === true, Number(bytes) || 0, ext)) return false;
    await save(a, false).catch(() => {});
    return true;
  });

  ipcMain.handle('usage-list', () => readIndex());
}
