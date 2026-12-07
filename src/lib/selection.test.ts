import { describe, expect, it } from 'vitest';
import { menuTargetsFor } from './selection';

describe('menuTargetsFor', () => {
  it('acts on the whole selection when the clicked item is part of it', () => {
    expect(menuTargetsFor('a', new Set(['a', 'b']))).toEqual(['a', 'b']);
  });
  it('acts on the clicked item alone otherwise', () => {
    expect(menuTargetsFor('c', new Set(['a', 'b']))).toEqual(['c']);
    expect(menuTargetsFor('a', new Set(['a']))).toEqual(['a']);
    expect(menuTargetsFor('a', new Set())).toEqual(['a']);
  });
});
