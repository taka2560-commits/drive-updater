// Pure tree helpers for the disk-usage analysis (no Electron / fs access, so they are unit-tested).
import path from 'node:path';

export interface Node {
  name: string;
  bytes: number; // 配下すべての合計
  files: number; // 配下すべてのファイル数
  dirs: number; // 配下すべてのフォルダ数
  own: Record<string, [number, number]>; // 直下のファイルのみ: 拡張子 → [件数, バイト]
  kids: Node[];
}

export interface BigFile {
  path: string;
  bytes: number;
  modifiedAt: number;
}

export const newNode = (name: string): Node => ({ name, bytes: 0, files: 0, dirs: 0, own: {}, kids: [] });

/** Fill bytes/files/dirs bottom-up (iterative: deep trees must not overflow the stack). */
export function sumUp(root: Node) {
  const order: Node[] = [];
  const stack = [root];
  while (stack.length) {
    const n = stack.pop()!;
    order.push(n);
    for (const k of n.kids) stack.push(k);
  }
  for (let i = order.length - 1; i >= 0; i--) {
    const n = order[i];
    let bytes = 0;
    let files = 0;
    for (const [c, b] of Object.values(n.own)) {
      files += c;
      bytes += b;
    }
    let dirs = n.kids.length;
    for (const k of n.kids) {
      bytes += k.bytes;
      files += k.files;
      dirs += k.dirs;
    }
    n.bytes = bytes;
    n.files = files;
    n.dirs = dirs;
  }
}

// Compact on disk: [name, [ext, count, bytes, ...], kids]. Totals are recomputed on load.
export type Packed = [string, (string | number)[], Packed[]];

export function pack(n: Node): Packed {
  const own: (string | number)[] = [];
  for (const [ext, [c, b]] of Object.entries(n.own)) own.push(ext, c, b);
  return [n.name, own, n.kids.map(pack)];
}

export function unpack(p: Packed): Node {
  const n = newNode(p[0]);
  for (let i = 0; i < p[1].length; i += 3) n.own[p[1][i] as string] = [p[1][i + 1] as number, p[1][i + 2] as number];
  n.kids = p[2].map(unpack);
  return n;
}

/** Path segments of `target` below `root`, [] for the root itself, or null when outside it. */
export function segmentsBelow(root: string, target: string): string[] | null {
  if (target === root) return [];
  const rel = path.relative(root, target);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep);
}

/** The chain of nodes from the tree root down to `target` (inclusive), or null when missing. */
export function nodeChain(tree: Node, root: string, target: string): Node[] | null {
  const segs = segmentsBelow(root, target);
  if (!segs) return null;
  const chain = [tree];
  for (const seg of segs) {
    const next = chain[chain.length - 1].kids.find((k) => k.name === seg);
    if (!next) return null;
    chain.push(next);
  }
  return chain;
}

export function findNode(tree: Node, root: string, target: string): Node | null {
  const chain = nodeChain(tree, root, target);
  return chain ? chain[chain.length - 1] : null;
}

/** Whether `p` is `dir` itself or somewhere below it. */
export function isUnder(dir: string, p: string): boolean {
  if (p === dir) return true;
  const prefix = dir.endsWith(path.sep) ? dir : dir + path.sep;
  return p.startsWith(prefix);
}

/** Per-extension totals of the whole subtree, biggest first. */
export function subtreeExts(n: Node): [string, number, number][] {
  const exts = new Map<string, [number, number]>();
  const stack = [n];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const [ext, [c, b]] of Object.entries(cur.own)) {
      const e = exts.get(ext) ?? [0, 0];
      e[0] += c;
      e[1] += b;
      exts.set(ext, e);
    }
    for (const k of cur.kids) stack.push(k);
  }
  return [...exts.entries()].map(([ext, [c, b]]) => [ext, c, b] as [string, number, number]).sort((x, y) => y[2] - x[2]);
}

/** Files of `list` under `target`, biggest first, with their base name. */
export function filesUnder(list: BigFile[], target: string, max: number) {
  return list
    .filter((f) => isUnder(target, f.path))
    .sort((x, y) => y.bytes - x.bytes)
    .slice(0, max)
    .map((f) => ({ ...f, name: path.basename(f.path) }));
}
