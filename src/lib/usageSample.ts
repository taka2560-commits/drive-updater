// Fake disk-usage data for the browser preview (no Electron API), so the screen
// can be designed and tested without scanning a real disk.
import type { DiskInfo, UsageAnalyzeResult, UsageNode, UsageProgress, UsageSummary } from '../types';

interface SampleDir {
  name: string;
  files: [name: string, bytes: number][];
  kids: SampleDir[];
}

const MB = 1_048_576;
const GB = 1024 * MB;

const ROOT = 'C:\\Users\\taka\\Documents';
const TREE: SampleDir = {
  name: ROOT,
  files: [['メモ.txt', 12_000], ['見積書.xlsx', 240_000]],
  kids: [
    {
      name: '動画素材',
      files: [['現場撮影_01.mp4', 2.4 * GB], ['現場撮影_02.mp4', 1.7 * GB], ['ナレーション.wav', 320 * MB]],
      kids: [{ name: '書き出し', files: [['完成版.mp4', 980 * MB]], kids: [] }],
    },
    {
      name: '図面',
      files: [['平面図.dwg', 48 * MB], ['断面図.dwg', 36 * MB], ['配置図.dxf', 22 * MB], ['図面一式.pdf', 64 * MB]],
      kids: [
        { name: '旧版', files: [['平面図_v1.dwg', 41 * MB], ['平面図_v2.dwg', 44 * MB]], kids: [] },
        { name: '写真', files: Array.from({ length: 24 }, (_, i) => [`IMG_${1000 + i}.jpg`, 4.2 * MB] as [string, number]), kids: [] },
      ],
    },
    {
      name: 'バックアップ',
      files: [['2025年度.zip', 1.1 * GB], ['2026年上期.zip', 760 * MB], ['完成版.mp4', 980 * MB]],
      kids: [],
    },
    {
      name: '書類',
      files: [['報告書.docx', 2.1 * MB], ['議事録.docx', 0.4 * MB], ['提案資料.pptx', 18 * MB], ['集計.xlsx', 3.3 * MB]],
      kids: [],
    },
    { name: 'ツール', files: [['setup.exe', 140 * MB], ['viewer.msi', 62 * MB]], kids: [] },
  ],
};

const sep = '\\';
const extOf = (n: string) => (n.includes('.') ? n.slice(n.lastIndexOf('.') + 1).toLowerCase() : '');

function totals(d: SampleDir): { bytes: number; files: number; dirs: number } {
  let bytes = d.files.reduce((s, [, b]) => s + b, 0);
  let files = d.files.length;
  let dirs = d.kids.length;
  for (const k of d.kids) {
    const t = totals(k);
    bytes += t.bytes;
    files += t.files;
    dirs += t.dirs;
  }
  return { bytes, files, dirs };
}

function allFiles(d: SampleDir, at: string): { path: string; name: string; bytes: number }[] {
  return [
    ...d.files.map(([name, bytes]) => ({ path: at + sep + name, name, bytes })),
    ...d.kids.flatMap((k) => allFiles(k, at + sep + k.name)),
  ];
}

let scannedAt = Date.now() - 3 * 3_600_000;
let dupsCheckedAt: number | null = null;

// Pretend these were untouched for over a year, and this is how folders changed since last time.
const OLD = new Set(['2025年度.zip', '平面図_v1.dwg', '平面図_v2.dwg', 'viewer.msi']);
const DELTA: Record<string, number> = { 動画素材: 1.2 * GB, バックアップ: -300 * MB, 図面: 12 * MB };
const DUP = { bytes: 980 * MB, paths: [`${ROOT}\\動画素材\\書き出し\\完成版.mp4`, `${ROOT}\\バックアップ\\完成版.mp4`] };

function view(path: string): UsageNode | null {
  const rel = path === ROOT ? [] : path.slice(ROOT.length + 1).split(sep);
  let d: SampleDir | undefined = TREE;
  for (const seg of rel) {
    d = d.kids.find((k) => k.name === seg);
    if (!d) return null;
  }
  const files = allFiles(d, path);
  const exts = new Map<string, [number, number]>();
  for (const f of files) {
    const e = exts.get(extOf(f.name)) ?? [0, 0];
    e[0]++;
    e[1] += f.bytes;
    exts.set(extOf(f.name), e);
  }
  return {
    root: ROOT,
    scannedAt,
    inaccessible: 0,
    path,
    name: d === TREE ? ROOT : d.name,
    ...totals(d),
    children: d.kids
      .map((k) => ({ name: k.name, path: path + sep + k.name, ...totals(k), delta: d === TREE ? (DELTA[k.name] ?? 0) : null }))
      .sort((a, b) => b.bytes - a.bytes),
    exts: [...exts.entries()].map(([e, [c, b]]) => [e, c, b] as [string, number, number]).sort((a, b) => b[2] - a[2]),
    largest: files
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 50)
      .map((f) => ({ ...f, modifiedAt: OLD.has(f.name) ? scannedAt - 400 * 86_400_000 : scannedAt - 86_400_000 })),
    stale: files
      .filter((f) => OLD.has(f.name))
      .sort((a, b) => b.bytes - a.bytes)
      .map((f) => ({ ...f, modifiedAt: scannedAt - 400 * 86_400_000 })),
    prevScannedAt: d === TREE ? scannedAt - 30 * 86_400_000 : null,
    delta: d === TREE ? Object.values(DELTA).reduce((a, b) => a + b, 0) : null,
    dups: dupsCheckedAt && DUP.paths.some((p) => p.startsWith(path)) ? [DUP] : dupsCheckedAt ? [] : null,
    dupsWasted: dupsCheckedAt && DUP.paths.some((p) => p.startsWith(path)) ? DUP.bytes : 0,
    dupsCheckedAt,
    dupCandidateFiles: 2,
  };
}

const listeners = new Set<(p: UsageProgress) => void>();

// One drive per state (ok / warn-free / critical) so the browser preview shows every colour.
const SAMPLE_DISKS: DiskInfo[] = [
  { id: 'C:', root: 'C:\\', label: 'Windows', kind: 'local', fileSystem: 'NTFS', total: 476 * GB, free: 76.3 * GB, system: true },
  { id: 'D:', root: 'D:\\', label: 'データ', kind: 'local', fileSystem: 'NTFS', total: 1863 * GB, free: 1101 * GB, system: false },
  { id: 'E:', root: 'E:\\', label: 'USB メモリ', kind: 'removable', fileSystem: 'exFAT', total: 58.2 * GB, free: 4.1 * GB, system: false },
];

export const sampleUsageApi = {
  async listDisks(): Promise<DiskInfo[]> {
    return SAMPLE_DISKS;
  },
  async listUsage(): Promise<UsageSummary[]> {
    const t = totals(TREE);
    return [{ root: ROOT, scannedAt, bytes: t.bytes, files: t.files }];
  },
  async getUsageNode(root: string, path: string): Promise<UsageNode | null> {
    return root === ROOT ? view(path) : null;
  },
  async analyzeUsage(root: string): Promise<UsageAnalyzeResult> {
    if (root !== ROOT) return { error: 'not-found' };
    const t = totals(TREE);
    for (let i = 1; i <= 4; i++) {
      await new Promise((r) => setTimeout(r, 150));
      listeners.forEach((cb) =>
        cb({ root, files: Math.round((t.files * i) / 4), bytes: (t.bytes * i) / 4, dirs: t.dirs, current: root }),
      );
    }
    scannedAt = Date.now();
    return { ok: true, root, scannedAt };
  },
  async checkUsageDups(root: string): Promise<UsageAnalyzeResult> {
    for (let i = 1; i <= 2; i++) {
      await new Promise((r) => setTimeout(r, 150));
      listeners.forEach((cb) => cb({ root, phase: 'dups', files: i, total: 2, bytes: i * 64 * 1024, dirs: 0, current: DUP.paths[i - 1] }));
    }
    dupsCheckedAt = Date.now();
    listeners.forEach((cb) => cb({ root, phase: 'dups', files: 2, total: 2, bytes: 0, dirs: 0, current: '', done: true }));
    return { ok: true, root, scannedAt };
  },
  async removeFromUsage(): Promise<boolean> {
    return false; // the preview never deletes anything
  },
  async cancelUsage() {},
  async usageStatus(): Promise<UsageProgress | null> {
    return null;
  },
  onUsageProgress(cb: (p: UsageProgress) => void) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
};
