import { describe, expect, it } from 'vitest';
import { nameRanges, search, tokenize, type IndexEntry } from './searchMatch';

const entry = (p: string, modifiedAt = 0, isDir = false): IndexEntry => {
  const name = p.split('/').pop()!;
  return { path: p, name, pathLower: p.toLowerCase(), nameLower: name.toLowerCase(), modifiedAt, sizeBytes: 1, isDir };
};

const entries = [
  entry('/d/図面/old-plan.dwg', 5),
  entry('/d/図面/Plan_A.dwg', 1),
  entry('/d/図面/plan_b.dwg', 9),
  entry('/d/plan/readme.txt', 50),
  entry('/d/other/memo.txt', 99),
];

describe('quick search', () => {
  it('tokenizes on whitespace, case-insensitively', () => {
    expect(tokenize('  Plan  DWG ')).toEqual(['plan', 'dwg']);
    expect(tokenize('   ')).toEqual([]);
  });

  it('ranks prefix matches, then name matches, then folder matches; newest first within a tier', () => {
    expect(search(entries, 'plan').map((h) => h.name)).toEqual(['plan_b.dwg', 'Plan_A.dwg', 'old-plan.dwg', 'readme.txt']);
  });

  it('requires every word, allowing words to match folder names', () => {
    expect(search(entries, '図面 _a').map((h) => h.name)).toEqual(['Plan_A.dwg']);
    expect(search(entries, 'plan memo')).toEqual([]);
  });

  it('returns nothing for an empty query and respects the limit', () => {
    expect(search(entries, '')).toEqual([]);
    expect(search(entries, 'd', 2)).toHaveLength(2);
  });

  it('returns merged highlight ranges within the name', () => {
    expect(search(entries, 'plan dwg')[0].ranges).toEqual([
      [0, 4],
      [7, 10],
    ]);
    expect(nameRanges('abcdef', ['bc', 'cd'])).toEqual([[1, 4]]);
    expect(nameRanges('abc', ['zz'])).toEqual([]);
  });
});
