import { describe, expect, it } from 'vitest';
import { arrivalText, findArrivals } from './arrivals';

const T = 1_700_000_000_000;
const f = (name: string, modifiedAt: number, createdAt = modifiedAt, isDir = false) => ({
  path: `C:\\x\\${name}`,
  name,
  isDir,
  modifiedAt,
  createdAt,
});

describe('findArrivals', () => {
  const old = [f('a.txt', T - 9e6), f('b.txt', T - 8e6)];

  it('finds new and changed files since the previous scan', () => {
    const next = [f('a.txt', T + 5000, T - 9e6), f('b.txt', T - 8e6), f('c.txt', T + 6000)];
    expect(findArrivals(old, next, T)).toEqual([
      { path: 'C:\\x\\a.txt', name: 'a.txt', isNew: false },
      { path: 'C:\\x\\c.txt', name: 'c.txt', isNew: true },
    ]);
  });
  it('counts a copied file by when it was created, not by its old modified time', () => {
    expect(findArrivals(old, [...old, f('copy.txt', T - 5e9, T + 100)], T).map((a) => a.name)).toEqual(['copy.txt']);
  });
  it('ignores old files that only came into view, folders, and the very first list', () => {
    expect(findArrivals(old, [...old, f('deep.txt', T - 1e7)], T)).toEqual([]);
    expect(findArrivals(old, [...old, f('dir', T + 100, T + 100, true)], T)).toEqual([]);
    expect(findArrivals([], [f('c.txt', T + 100)], T)).toEqual([]);
  });
  it('does not report the same change twice', () => {
    const list = [f('a.txt', T + 100)];
    expect(findArrivals(list, list, T)).toEqual([]);
  });
});

describe('arrivalText', () => {
  it('names a single file and counts several', () => {
    const a = { path: 'p', name: '予算表.xlsx', isNew: false };
    expect(arrivalText([])).toBe('新しい更新はありません');
    expect(arrivalText([a])).toBe('予算表.xlsx が更新されました');
    expect(arrivalText([{ ...a, isNew: true }])).toBe('予算表.xlsx が増えました');
    expect(arrivalText([a, a])).toBe('2 件の更新が届きました');
  });
});
