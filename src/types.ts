// Data model — see handoff/IMPLEMENTATION_SPEC.md §1

export type FolderKey =
  | 'desktop'
  | 'documents'
  | 'downloads'
  | `custom:${string}`;

export interface FolderDef {
  key: FolderKey;
  label: string;
  path: string;
  icon: string;
  isStandard: boolean;
}

export interface FileEntry {
  path: string;
  name: string;
  ext: string; // lowercase, no dot
  folder: FolderKey;
  sizeBytes: number;
  modifiedAt: number; // unix ms
  accessedAt: number; // unix ms
  createdAt: number; // unix ms
  isDir: boolean;
}

export type FileTypeFilter =
  | 'all'
  | 'docs'
  | 'sheets'
  | 'pdf'
  | 'image'
  | 'slides'
  | 'cad'
  | 'other';

export type SortKey = 'modified' | 'name' | 'size';
export type SortDir = 'asc' | 'desc';
export type ViewMode = 'list' | 'timeline' | 'calendar';

export type PeriodFilter = 'all' | '1d' | '7d' | '14d' | '30d';

// Quick filters. 'all' = no constraint.
export type DateRange = 'all' | 'today' | 'week' | 'month';
export type SizeFilter = 'all' | 'gt1mb' | 'gt10mb' | 'gt100mb';

export type Screen = 'main' | 'starred' | 'settings' | 'usage';

// --- 容量分析 (electron/usage.ts と一致させる) ---
export interface UsageChild {
  name: string;
  path: string;
  bytes: number;
  files: number;
  dirs: number;
  delta: number | null; // size change since the previous analysis (null: no previous one)
}

export interface UsageFile {
  path: string;
  name: string;
  bytes: number;
  modifiedAt: number;
}

export interface UsageDupGroup {
  bytes: number; // size of each copy
  paths: string[];
}

export interface UsageNode {
  root: string;
  scannedAt: number;
  inaccessible: number; // 読めなかったフォルダの数
  path: string;
  name: string;
  bytes: number;
  files: number;
  dirs: number;
  children: UsageChild[]; // サイズ降順
  exts: [ext: string, count: number, bytes: number][]; // 配下の拡張子別、サイズ降順
  largest: UsageFile[];
  stale: UsageFile[]; // big files not modified for a year
  prevScannedAt: number | null; // previous analysis of this folder, for the change column
  delta: number | null;
  dups: UsageDupGroup[] | null; // null: not checked yet
  dupsWasted: number; // bytes freed by keeping one copy of each duplicate (whole subtree)
  dupsCheckedAt: number | null;
  dupCandidateFiles: number | null; // same-size files to check; null: re-analyze to enable
}

/** A drive with its size and free space (PC のドライブ容量). Mirrors electron/diskParse.ts `Disk`. */
export interface DiskInfo {
  /** "C:" (or "/" off Windows). */
  id: string;
  /** Path for the disk-usage analysis, e.g. "C:\\". */
  root: string;
  /** Volume label ("" when none). */
  label: string;
  kind: 'local' | 'removable' | 'network' | 'optical' | 'unknown';
  fileSystem: string;
  total: number;
  free: number;
  system: boolean;
}

export interface UsageSummary {
  root: string;
  scannedAt: number;
  bytes: number;
  files: number;
}

export interface UsageProgress {
  root: string;
  files: number;
  bytes: number;
  dirs: number;
  current: string;
  phase?: 'scan' | 'dups';
  total?: number; // dups: files to compare
  done?: boolean; // sent once when the analysis ends (finished or canceled)
}

export type UsageAnalyzeResult =
  | { ok: true; root: string; scannedAt: number }
  | { canceled: true }
  | { error: string };
export type SettingsTab = 'appearance' | 'behavior' | 'exclude' | 'folders' | 'about';

export interface QuickSearchHit {
  path: string;
  name: string;
  modifiedAt: number;
  sizeBytes: number;
  isDir: boolean;
  ranges: [number, number][]; // matched [start, end) in name
}

export interface QuickSearchResult {
  results: QuickSearchHit[];
  indexing: boolean; // the index is still being built; results may be incomplete
}

/** Auto-update status (mirrors electron/updater.ts). */
export type UpdateState =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'none'; checkedAt: number }
  | { state: 'available'; version: string }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'downloaded'; version: string }
  | { state: 'error'; message: string }
  | { state: 'unsupported' };
