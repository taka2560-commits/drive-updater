import { describe, expect, it } from 'vitest';
import { groupByKind, usageKindOf } from './usageKind';

describe('usageKind', () => {
  it('adds video/audio/archive/app kinds on top of the list kinds', () => {
    expect(usageKindOf('MP4')).toBe('video');
    expect(usageKindOf('wav')).toBe('audio');
    expect(usageKindOf('zip')).toBe('archive');
    expect(usageKindOf('exe')).toBe('app');
    expect(usageKindOf('pdf')).toBe('pdf');
    expect(usageKindOf('xyz')).toBe('other');
  });
  it('sums extensions into kinds, biggest first', () => {
    const out = groupByKind([
      ['mp4', 2, 100],
      ['mov', 1, 50],
      ['pdf', 3, 120],
    ]);
    expect(out.map((k) => [k.kind, k.count, k.bytes])).toEqual([
      ['video', 3, 150],
      ['pdf', 3, 120],
    ]);
  });
});
