// File-name index of every watched folder (all depths) for the quick search.
// Built in the background and kept in memory; rebuilt when it is stale or files changed.
import { ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { createLimiter } from './limiter';
import { search, type IndexEntry } from './searchMatch';

const MAX_ENTRIES = 300_000;
const STALE_MS = 3 * 60_000;
const DIR_WORKERS = 8;

interface Build {
  key: string;
  entries: IndexEntry[];
  canceled: boolean;
  done: boolean;
  startedAt: number;
}

let current: Build | null = null; // the index answering searches
let pending: Build | null = null; // a rebuild in progress (replaces `current` when done)
let dirty = false;

/** Something changed on disk: rebuild before the next search after this one. */
export function markSearchIndexDirty() {
  dirty = true;
}

async function fill(b: Build, roots: string[], exclude: Set<string>) {
  const limit = createLimiter(32);
  const queue = [...roots];
  let head = 0; // read position: shift() would make a big walk quadratic
  const visit = async (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = await limit(() => fs.promises.readdir(dir, { withFileTypes: true }));
    } catch {
      return;
    }
    await Promise.all(
      entries.map(async (d) => {
        if (b.canceled || b.entries.length >= MAX_ENTRIES) return;
        // Same rules as the list scan: no dotfiles, Office lock files, excluded names or links.
        const name = d.name;
        if (name.startsWith('.') || name.startsWith('~$') || exclude.has(name.toLowerCase())) return;
        if (d.isSymbolicLink()) return;
        const full = path.join(dir, name);
        let st: fs.Stats;
        try {
          st = await limit(() => fs.promises.stat(full));
        } catch {
          return;
        }
        const isDir = st.isDirectory();
        b.entries.push({
          path: full,
          name,
          pathLower: full.toLowerCase(),
          nameLower: name.toLowerCase(),
          modifiedAt: st.mtimeMs,
          sizeBytes: isDir ? 0 : st.size,
          isDir,
        });
        if (isDir) queue.push(full);
      }),
    );
  };
  await new Promise<void>((resolve) => {
    let active = 0;
    const pump = () => {
      while (!b.canceled && active < DIR_WORKERS && head < queue.length) {
        const dir = queue[head++]; // breadth-first: shallow (usually more relevant) files come first
        active++;
        visit(dir).finally(() => {
          active--;
          pump();
        });
      }
      if (active === 0 && (head >= queue.length || b.canceled)) resolve();
    };
    pump();
  });
}

function startBuild(key: string, roots: string[], exclude: string[]): Build {
  if (pending) pending.canceled = true;
  const b: Build = { key, entries: [], canceled: false, done: false, startedAt: Date.now() };
  pending = b;
  dirty = false;
  void fill(b, roots, new Set(exclude.map((k) => k.toLowerCase()))).then(() => {
    if (b.canceled) return;
    b.done = true;
    current = b;
    if (pending === b) pending = null;
  });
  return b;
}

export function registerSearchIpc() {
  ipcMain.handle('quick-search', (_e, query: string, roots: string[], exclude: string[]) => {
    if (typeof query !== 'string' || !Array.isArray(roots)) return { results: [], indexing: false };
    const validRoots = [...new Set(roots.filter((r) => typeof r === 'string' && r))];
    const ex = Array.isArray(exclude) ? exclude.filter((k) => typeof k === 'string') : [];
    const key = JSON.stringify([validRoots, [...ex].sort()]);

    const usable = current?.key === key ? current : null;
    if (!usable) {
      // Different folders/exclusions: answer from the partial new index while it fills.
      if (pending?.key !== key) startBuild(key, validRoots, ex);
    } else if (!pending && (dirty || Date.now() - usable.startedAt > STALE_MS)) {
      startBuild(key, validRoots, ex); // refresh in the background; keep answering from `usable`
    }

    const source = usable ?? (pending?.key === key ? pending : null);
    return {
      results: source ? search(source.entries, query) : [],
      indexing: !usable,
    };
  });
}
