import { describe, expect, it } from 'vitest';
import { HEATMAP_DAYS, buildHeatmap, buildSummary } from './heatmap';
import { fileAt } from './testFiles';

const now = new Date(2026, 5, 10, 15, 0); // Wed
const at = (d: number, h = 10) => new Date(2026, 5, d, h).getTime();

describe('buildHeatmap', () => {
  it('covers 63 days ending today and ignores folders', () => {
    const cells = buildHeatmap(
      [fileAt('a', at(10)), fileAt('b', at(10)), fileAt('c', at(9)), fileAt('dir', at(9), { isDir: true })],
      now,
    );
    expect(cells).toHaveLength(HEATMAP_DAYS);
    const last = cells[cells.length - 1];
    expect(last).toMatchObject({ date: '2026-06-10', count: 2, level: 5, isToday: true });
    expect(cells[cells.length - 2]).toMatchObject({ date: '2026-06-09', count: 1 });
    expect(cells[0].count).toBe(0);
    expect(cells[0].level).toBe(0);
  });
});

describe('buildSummary', () => {
  it('counts today / this week / this month and the busiest day', () => {
    const s = buildSummary(
      [fileAt('a', at(10)), fileAt('b', at(8)), fileAt('c', at(8)), fileAt('d', at(2)), fileAt('e', new Date(2026, 4, 1).getTime())],
      now,
    );
    expect(s).toMatchObject({ todayCount: 1, weekCount: 3, monthCount: 4, totalBytes: 500, maxDay: '2026-06-08', maxCount: 2 });
  });
});
