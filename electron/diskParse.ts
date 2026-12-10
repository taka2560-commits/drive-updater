// Pure helpers for the drive list (PC のドライブ容量). Kept free of Electron/fs so they can be unit tested.

export type DiskKind = 'local' | 'removable' | 'network' | 'optical' | 'unknown';

export interface Disk {
  /** Drive id as shown to the user, e.g. "C:" (or "/" off Windows). */
  id: string;
  /** Path to hand to the disk-usage analysis, e.g. "C:\\". */
  root: string;
  /** Volume label ("" when the drive has none). */
  label: string;
  kind: DiskKind;
  fileSystem: string;
  total: number;
  free: number;
  system: boolean;
}

/** Win32_LogicalDisk.DriveType → kind. */
export function driveKind(type: unknown): DiskKind {
  switch (Number(type)) {
    case 2:
      return 'removable';
    case 3:
      return 'local';
    case 4:
      return 'network';
    case 5:
      return 'optical';
    default:
      return 'unknown';
  }
}

const KIND_ORDER: Record<DiskKind, number> = { local: 0, removable: 1, network: 2, optical: 3, unknown: 4 };

/** System drive first, then local → removable → network → optical → unknown, each by drive letter. */
export function sortDisks(disks: Disk[]): Disk[] {
  return [...disks].sort(
    (a, b) =>
      Number(b.system) - Number(a.system) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      a.id.localeCompare(b.id),
  );
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/**
 * Parse `Get-CimInstance Win32_LogicalDisk | Select DeviceID,DriveType,VolumeName,FileSystem,Size,FreeSpace
 * | ConvertTo-Json`. PowerShell emits a bare object for a single drive and nothing for none. Drives without
 * a size (an empty DVD drive, a card reader with no card) are left out. Returns null when the text isn't JSON.
 */
export function parseCimDisks(text: string, systemDrive = 'C:'): Disk[] | null {
  const trimmed = text.trim();
  if (!trimmed) return [];
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return null;
  }
  const items = Array.isArray(data) ? data : data && typeof data === 'object' ? [data] : null;
  if (!items) return null;
  const sys = systemDrive.toUpperCase();
  const disks: Disk[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const r = it as Record<string, unknown>;
    const id = str(r.DeviceID).toUpperCase();
    const total = num(r.Size);
    const free = num(r.FreeSpace);
    if (!/^[A-Z]:$/.test(id) || !(total > 0) || !(free >= 0)) continue;
    disks.push({
      id,
      root: `${id}\\`,
      label: str(r.VolumeName),
      kind: driveKind(r.DriveType),
      fileSystem: str(r.FileSystem),
      total,
      free: Math.min(free, total),
      system: id === sys,
    });
  }
  return sortDisks(disks);
}

/** Build a disk from fs.statfs numbers (bsize, blocks, bavail); null when the sizes make no sense. */
export function diskFromStatfs(
  id: string,
  root: string,
  s: { bsize: number; blocks: number; bavail: number },
  system: boolean,
): Disk | null {
  const total = s.bsize * s.blocks;
  const free = s.bsize * s.bavail;
  if (!(total > 0) || !(free >= 0)) return null;
  return { id, root, label: '', kind: 'unknown', fileSystem: '', total, free: Math.min(free, total), system };
}
