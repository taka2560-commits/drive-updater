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

// POSIX paths: the tests run on Linux CI (the code uses node:path, so Windows uses \ the same way).
function sample(): Node {
  const root = newNode('/r');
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
    expect(segmentsBelow('/r', '/r')).toEqual([]);
    expect(segmentsBelow('/r', '/r/b/deep')).toEqual(['b', 'deep']);
    expect(segmentsBelow('/r', '/other')).toBeNull();
    expect(findNode(t, '/r', '/r/b/deep')?.bytes).toBe(300);
    expect(findNode(t, '/r', '/r/missing')).toBeNull();
    expect(nodeChain(t, '/r', '/r/b/deep')?.map((n) => n.name)).toEqual(['/r', 'b', 'deep']);
  });

  it('aggregates extensions over a subtree', () => {
    expect(subtreeExts(sample())).toEqual([
      ['mp4', 1, 1000],
      ['zip', 3, 300],
      ['txt', 3, 15],
    ]);
  });

  it('isUnder does not match folders that only share a prefix', () => {
    expect(isUnder('/r/a', '/r/a/x')).toBe(true);
    expect(isUnder('/r/a', '/r/a')).toBe(true);
    expect(isUnder('/r/a', '/r/ab/x')).toBe(false);
    expect(isUnder('/', '/x')).toBe(true);
  });

  it('filesUnder filters, sorts and limits', () => {
    const list = [
      { path: '/r/a/1', bytes: 5, modifiedAt: 0 },
      { path: '/r/b/2', bytes: 9, modifiedAt: 0 },
      { path: '/r/a/3', bytes: 7, modifiedAt: 0 },
    ];
    expect(filesUnder(list, '/r/a', 10).map((f) => f.name)).toEqual(['3', '1']);
    expect(filesUnder(list, '/r', 1).map((f) => f.name)).toEqual(['2']);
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
        [10, ['/r/a/1', '/r/b/1', '/r/b/2']],
        [50, ['/r/b/x', '/r/b/y']],
        [99, ['/r/a/only']],
      ]),
    );
    expect(groups).toHaveLength(2);
    expect(wastedBytes(groups[0])).toBe(20);
    expect(dupsUnder(groups, '/r', 10).map((g) => g.bytes)).toEqual([50, 10]);
    expect(dupsUnder(groups, '/r/a', 10).map((g) => g.bytes)).toEqual([10]);
  });
});

describe('removePath', () => {
  const setup = () => {
    const tree = sample();
    return {
      root: '/r',
      tree,
      largest: [
        { path: '/r/a/movie.mp4', bytes: 1000, modifiedAt: 0 },
        { path: '/r/b/deep/x.zip', bytes: 100, modifiedAt: 0 },
      ],
      stale: [{ path: '/r/b/deep/x.zip', bytes: 100, modifiedAt: 0 }],
      dups: [{ bytes: 100, paths: ['/r/b/deep/x.zip', '/r/a/x.zip'] }],
    };
  };

  it('removes a file and fixes totals up to the root', () => {
    const a = setup();
    expect(removePath(a, '/r/a/movie.mp4', false, 1000, 'mp4')).toBe(true);
    expect([a.tree.bytes, a.tree.files]).toEqual([315, 6]);
    expect(a.tree.kids[0].own.mp4).toBeUndefined();
    expect(a.largest.map((f) => f.path)).toEqual(['/r/b/deep/x.zip']);
  });

  it('removes a folder with everything below it from the lists and duplicate groups', () => {
    const a = setup();
    expect(removePath(a, '/r/b', true, 0, '')).toBe(true);
    expect([a.tree.bytes, a.tree.files, a.tree.dirs]).toEqual([1015, 4, 1]);
    expect(a.largest).toHaveLength(1);
    expect(a.stale).toHaveLength(0);
    expect(a.dups).toEqual([]); // a group left with one copy is no longer a duplicate
  });

  it('reports unknown paths', () => {
    const a = setup();
    expect(removePath(a, '/r/zzz/file.txt', false, 1, 'txt')).toBe(false);
    expect(removePath(a, '/r/a/none.pdf', false, 1, 'pdf')).toBe(false);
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
