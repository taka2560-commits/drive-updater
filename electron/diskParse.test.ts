import { describe, expect, it } from 'vitest';
import { diskFromStatfs, driveKind, parseCimDisks, sortDisks, type Disk } from './diskParse';

describe('parseCimDisks', () => {
  it('reads an array of drives and orders system → local → removable → network', () => {
    const json = JSON.stringify([
      { DeviceID: 'Z:', DriveType: 4, VolumeName: 'share', FileSystem: 'NTFS', Size: 4000, FreeSpace: 1000 },
      { DeviceID: 'E:', DriveType: 2, VolumeName: 'USB', FileSystem: 'FAT32', Size: 64, FreeSpace: 4 },
      { DeviceID: 'D:', DriveType: 3, VolumeName: 'Data', FileSystem: 'NTFS', Size: 2000, FreeSpace: 1200 },
      { DeviceID: 'C:', DriveType: 3, VolumeName: 'Windows', FileSystem: 'NTFS', Size: 512, FreeSpace: 112 },
    ]);
    const disks = parseCimDisks(json, 'C:')!;
    expect(disks.map((d) => d.id)).toEqual(['C:', 'D:', 'E:', 'Z:']);
    expect(disks[0]).toEqual({
      id: 'C:',
      root: 'C:\\',
      label: 'Windows',
      kind: 'local',
      fileSystem: 'NTFS',
      total: 512,
      free: 112,
      system: true,
    });
    expect(disks[2].kind).toBe('removable');
    expect(disks[3].kind).toBe('network');
  });

  it('accepts the bare object PowerShell prints for a single drive', () => {
    const disks = parseCimDisks('{"DeviceID":"c:","DriveType":3,"VolumeName":null,"FileSystem":"NTFS","Size":100,"FreeSpace":40}');
    expect(disks).toHaveLength(1);
    expect(disks![0]).toMatchObject({ id: 'C:', label: '', system: true });
  });

  it('leaves out drives without a size (an empty DVD drive) and bad ids', () => {
    const json = JSON.stringify([
      { DeviceID: 'F:', DriveType: 5, Size: null, FreeSpace: null },
      { DeviceID: 'G:', DriveType: 2, Size: 0, FreeSpace: 0 },
      { DeviceID: 'weird', DriveType: 3, Size: 10, FreeSpace: 1 },
      null,
      { DeviceID: 'D:', DriveType: 3, Size: '300', FreeSpace: '500' },
    ]);
    const disks = parseCimDisks(json, 'C:')!;
    expect(disks.map((d) => d.id)).toEqual(['D:']);
    // Size arrives as a string on some systems; free never exceeds total.
    expect(disks[0]).toMatchObject({ total: 300, free: 300, system: false });
  });

  it('reads Japanese volume labels (UTF-8, possibly with a BOM)', () => {
    const json =
      '\uFEFF' +
      JSON.stringify([
        { DeviceID: 'E:', DriveType: 2, VolumeName: 'ソフト', FileSystem: 'FAT32', Size: 100, FreeSpace: 50 },
        { DeviceID: 'D:', DriveType: 3, VolumeName: '表計算データ', FileSystem: 'NTFS', Size: 100, FreeSpace: 50 },
      ]);
    expect(parseCimDisks(json)?.map((d) => d.label)).toEqual(['表計算データ', 'ソフト']);
  });

  it('returns [] for no output and null for text that is not JSON', () => {
    expect(parseCimDisks('')).toEqual([]);
    expect(parseCimDisks('  \r\n')).toEqual([]);
    expect(parseCimDisks('Get-CimInstance : Access denied')).toBeNull();
    expect(parseCimDisks('42')).toBeNull();
  });
});

describe('helpers', () => {
  it('maps drive types', () => {
    expect([2, 3, 4, 5, 6, undefined].map(driveKind)).toEqual(['removable', 'local', 'network', 'optical', 'unknown', 'unknown']);
  });

  it('builds a disk from statfs numbers', () => {
    expect(diskFromStatfs('/', '/', { bsize: 4096, blocks: 100, bavail: 25 }, true)).toMatchObject({
      total: 409600,
      free: 102400,
      system: true,
    });
    expect(diskFromStatfs('X:', 'X:\\', { bsize: 4096, blocks: 0, bavail: 0 }, false)).toBeNull();
  });

  it('sorts unknown kinds after the rest and keeps letters in order', () => {
    const d = (id: string, kind: Disk['kind'], system = false): Disk => ({
      id,
      root: id,
      label: '',
      kind,
      fileSystem: '',
      total: 1,
      free: 1,
      system,
    });
    expect(sortDisks([d('Y:', 'unknown'), d('E:', 'local'), d('D:', 'unknown', true), d('C:', 'local')]).map((x) => x.id)).toEqual([
      'D:',
      'C:',
      'E:',
      'Y:',
    ]);
  });
});
