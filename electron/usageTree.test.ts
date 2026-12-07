import { describe, expect, it } from 'vitest';
import {
  childDeltas,
  dupsUnder,
  filesUnder,
  findNode,
  isUnder,
  keepTop,
  newNode,
  nodeChain,
  pack,
  removePath,
  sameSizeGroups,
  segmentsBelow,
  subtreeExts,
  sumUp,
  trimTop,
  unpack,
  wastedBytes,
  type Node,
} from './usageTree';
import path from 'node:path';

// Paths go through path.resolve so the tests match node:path on every OS (\ on Windows).
const p = (s: string) => path.resolve(s);

function sample(): Node {
  const root = newNode(p('/r'));
  const a = newNode('a');
  const b = newNode('b');
  const deep = newNode('deep');
  root.own = { txt: [2, 10] };
  a.own = { mp4: [1, 1000], txt: [1, 5] };
  deep.own = { zip: [3, 300] };
  b.kids = [deep];
  root.kids = [a, b];
  sumUp(root);
  return root;
}

describe('usage tree', () => {
  it('sums bytes/files/dirs bottom-up', () => {
    const t = sample();
    expect([t.bytes, t.files, t.dirs]).toEqual([1315, 7, 3]);
    expect([t.kids[1].bytes, t.kids[1].files, t.kids[1].dirs]).toEqual([300, 3, 1]);
  });

  it('pack/unpack round-trips the tree', () => {
    const t = sample();
    const back = unpack(JSON.parse(JSON.stringify(pack(t))));
    sumUp(back);
    expect(back).toEqual(t);
  });

  it('finds nodes by path and rejects paths outside the root', () => {
    const t = sample();
    expect(segmentsBelow(p('/r'), p('/r'))).toEqual([]);
    expect(segmentsBelow(p('/r'), p('/r/b/deep'))).toEqual(['b', 'deep']);
    expect(segmentsBelow(p('/r'), p('/other'))).toBeNull();
    expect(findNode(t, p('/r'), p('/r/b/deep'))?.bytes).toBe(300);
    expect(findNode(t, p('/r'), p('/r/missing'))).toBeNull();
    expect(nodeChain(t, p('/r'), p('/r/b/deep'))?.map((n) => n.name)).toEqual([p('/r'), 'b', 'deep']);
  });

  it('aggregates extensions over a subtree', () => {
    expect(subtreeExts(sample())).toEqual([
      ['mp4', 1, 1000],
      ['zip', 3, 300],
      ['txt', 3, 15],
    ]);
  });

  it('isUnder does not match folders that only share a prefix', () => {
    expect(isUnder(p('/r/a'), p('/r/a/x'))).toBe(true);
    expect(isUnder(p('/r/a'), p('/r/a'))).toBe(true);
    expect(isUnder(p('/r/a'), p('/r/ab/x'))).toBe(false);
    expect(isUnder(p('/'), p('/x'))).toBe(true);
  });

  it('filesUnder filters, sorts and limits', () => {
    const list = [
      { path: p('/r/a/1'), bytes: 5, modifiedAt: 0 },
      { path: p('/r/b/2'), bytes: 9, modifiedAt: 0 },
      { path: p('/r/a/3'), bytes: 7, modifiedAt: 0 },
    ];
    expect(filesUnder(list, p('/r/a'), 10).map((f) => f.name)).toEqual(['3', '1']);
    expect(filesUnder(list, p('/r'), 1).map((f) => f.name)).toEqual(['2']);
  });
});

describe('keepTop', () => {
  it('keeps the biggest files once trimmed', () => {
    const list: { path: string; bytes: number; modifiedAt: number }[] = [];
    for (let i = 0; i < 10; i++) keepTop(list, { path: String(i), bytes: i, modifiedAt: 0 }, 2);
    trimTop(list, 2);
    expect(list.map((f) => f.bytes)).toEqual([9, 8]);
  });
});

describe('duplicates', () => {
  it('keeps only same-size groups and ranks by wasted space under a folder', () => {
    const groups = sameSizeGroups(
      new Map([
        [10, [p('/r/a/1'), p('/r/b/1'), p('/r/b/2')]],
        [50, [p('/r/b/x'), p('/r/b/y')]],
        [99, [p('/r/a/only')]],
      ]),
    );
    expect(groups).toHaveLength(2);
    expect(wastedBytes(groups[0])).toBe(20);
    expect(dupsUnder(groups, p('/r'), 10).map((g) => g.bytes)).toEqual([50, 10]);
    expect(dupsUnder(groups, p('/r/a'), 10).map((g) => g.bytes)).toEqual([10]);
  });
});

describe('removePath', () => {
  const setup = () => {
    const tree = sample();
    return {
      root: p('/r'),
      tree,
      largest: [
        { path: p('/r/a/movie.mp4'), bytes: 1000, modifiedAt: 0 },
        { path: p('/r/b/deep/x.zip'), bytes: 100, modifiedAt: 0 },
      ],
      stale: [{ path: p('/r/b/deep/x.zip'), bytes: 100, modifiedAt: 0 }],
      dups: [{ bytes: 100, paths: [p('/r/b/deep/x.zip'), p('/r/a/x.zip')] }],
    };
  };

  it('removes a file and fixes totals up to the root', () => {
    const a = setup();
    expect(removePath(a, p('/r/a/movie.mp4'), false, 1000, 'mp4')).toBe(true);
    expect([a.tree.bytes, a.tree.files]).toEqual([315, 6]);
    expect(a.tree.kids[0].own.mp4).toBeUndefined();
    expect(a.largest.map((f) => f.path)).toEqual([p('/r/b/deep/x.zip')]);
  });

  it('removes a folder with everything below it from the lists and duplicate groups', () => {
    const a = setup();
    expect(removePath(a, p('/r/b'), true, 0, '')).toBe(true);
    expect([a.tree.bytes, a.tree.files, a.tree.dirs]).toEqual([1015, 4, 1]);
    expect(a.largest).toHaveLength(1);
    expect(a.stale).toHaveLength(0);
    expect(a.dups).toEqual([]); // a group left with one copy is no longer a duplicate
  });

  it('reports unknown paths', () => {
    const a = setup();
    expect(removePath(a, p('/r/zzz/file.txt'), false, 1, 'txt')).toBe(false);
    expect(removePath(a, p('/r/a/none.pdf'), false, 1, 'pdf')).toBe(false);
  });
});

describe('childDeltas', () => {
  it('compares each child folder with the previous analysis', () => {
    const before = sample();
    const now = sample();
    now.kids[0].own.mp4 = [1, 1500];
    now.kids.push(newNode('new'));
    now.kids[2].own = { txt: [1, 7] };
    sumUp(now);
    const d = childDeltas(now, before);
    expect(Object.fromEntries(d)).toEqual({ a: 500, b: 0, new: 7 });
    expect(childDeltas(now, null).size).toBe(0);
  });
});
