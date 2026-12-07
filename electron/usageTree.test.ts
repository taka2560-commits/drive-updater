import { describe, expect, it } from 'vitest';
import { filesUnder, findNode, isUnder, newNode, nodeChain, pack, segmentsBelow, subtreeExts, sumUp, unpack, type Node } from './usageTree';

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
