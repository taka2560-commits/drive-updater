import type { FileEntry } from '../types';

/** Minimal FileEntry for tests. */
export function fileAt(name: string, modifiedAt: number, extra: Partial<FileEntry> = {}): FileEntry {
  return {
    path: `C:\\Docs\\${name}`,
    name,
    ext: name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '',
    folder: 'documents',
    sizeBytes: 100,
    modifiedAt,
    accessedAt: modifiedAt,
    createdAt: modifiedAt,
    isDir: false,
    ...extra,
  };
}
