import { describe, expect, it } from 'vitest';
import { baseName, dirName, isDirectChild, locationLabel, relativeTo, sepOf, trimTrailingSep } from './paths';

describe('paths', () => {
  it('detects the separator and trims trailing ones', () => {
    expect(sepOf('C:\\Users\\a')).toBe('\\');
    expect(sepOf('/home/a')).toBe('/');
    expect(trimTrailingSep('C:\\')).toBe('C:');
    expect(trimTrailingSep('/home/a//')).toBe('/home/a');
  });

  it('relativeTo works for normal folders and drive roots', () => {
    expect(relativeTo('C:\\Users\\a', 'C:\\Users\\a\\b\\c.txt')).toBe('b\\c.txt');
    expect(relativeTo('C:\\', 'C:\\Windows\\x.dll')).toBe('Windows\\x.dll');
    expect(relativeTo('/home/a', '/home/a/b')).toBe('b');
  });

  it('relativeTo rejects siblings that only share a prefix', () => {
    expect(relativeTo('C:\\Users\\a', 'C:\\Users\\ab\\x')).toBeNull();
    expect(relativeTo('/home/a', '/home/a')).toBeNull();
  });

  it('dirName and baseName', () => {
    expect(dirName('C:\\a\\b.txt')).toBe('C:\\a');
    expect(baseName('C:\\a\\b.txt')).toBe('b.txt');
    expect(baseName('/x/y')).toBe('y');
  });

  it('locationLabel joins folders under the watched root', () => {
    expect(locationLabel('ドキュメント', 'C:\\Docs', 'C:\\Docs\\f.txt')).toBe('ドキュメント');
    expect(locationLabel('ドキュメント', 'C:\\Docs', 'C:\\Docs\\図面\\10_CAD\\f.dwg')).toBe('ドキュメント › 図面 › 10_CAD');
  });

  it('isDirectChild', () => {
    expect(isDirectChild('C:\\Docs', 'C:\\Docs\\a.txt')).toBe(true);
    expect(isDirectChild('C:\\Docs', 'C:\\Docs\\sub\\a.txt')).toBe(false);
    expect(isDirectChild('C:\\', 'C:\\a.txt')).toBe(true);
  });
});
