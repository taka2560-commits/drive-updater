import { describe, expect, it } from 'vitest';
import { motionRank, parseMotion } from './motion';

describe('parseMotion', () => {
  it('starts out quiet, and for values it does not know', () => {
    expect(parseMotion(null)).toBe('subtle');
    expect(parseMotion('2')).toBe('subtle');
  });
  it('keeps a saved choice', () => {
    expect(parseMotion('full')).toBe('full');
    expect(parseMotion('off')).toBe('off');
  });
});

describe('motionRank', () => {
  it('only moves in the Midnight theme', () => {
    for (const t of ['earth', 'night', 'light', undefined]) expect(motionRank(t, 'full', false)).toBe(0);
    expect(motionRank('midnight', 'subtle', false)).toBe(1);
    expect(motionRank('midnight', 'full', false)).toBe(2);
    expect(motionRank('midnight', 'off', false)).toBe(0);
  });
  it('follows the OS "reduce motion" setting', () => {
    expect(motionRank('midnight', 'full', true)).toBe(0);
  });
});
