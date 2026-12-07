import { describe, expect, it } from 'vitest';
import { dateRangeStart, groupByTime, limitGroups, periodFilterStart } from './grouping';
import { fileAt } from './testFiles';

// Wednesday 2026-06-24 15:00 local
const now = new Date(2026, 5, 24, 15, 0);
const at = (d: number, h = 10) => new Date(2026, 5, d, h).getTime();

describe('groupByTime', () => {
  const files = [
    fileAt('today.txt', at(24)),
    fileAt('yesterday.txt', at(23)),
    fileAt('monday.txt', at(22)), // this week (week starts Monday)
    fileAt('lastweek.txt', at(16)),
    fileAt('thismonth.txt', at(3)),
    fileAt('older.txt', new Date(2026, 4, 20).getTime()),
  ];

  it('buckets by recency, newest bucket first', () => {
    const groups = groupByTime(files, now);
    expect(groups.map((g) => [g.key, g.files.map((f) => f.name)])).toEqual([
      ['today', ['today.txt']],
      ['yesterday', ['yesterday.txt']],
      ['thisWeek', ['monday.txt']],
      ['lastWeek', ['lastweek.txt']],
      ['thisMonth', ['thismonth.txt']],
      ['older', ['older.txt']],
    ]);
    expect(groups[0].subLabel).toBe('2026-06-24 (水)');
    expect(groups[0].totalBytes).toBe(100);
  });

  it('reverses bucket order for ascending sorts and skips empty buckets', () => {
    const groups = groupByTime([files[0], files[5]], now, true);
    expect(groups.map((g) => g.key)).toEqual(['older', 'today']);
  });
});

describe('range starts', () => {
  it('dateRangeStart uses calendar boundaries', () => {
    expect(dateRangeStart('all', now)).toBe(0);
    expect(dateRangeStart('today', now)).toBe(new Date(2026, 5, 24).getTime());
    expect(dateRangeStart('week', now)).toBe(new Date(2026, 5, 22).getTime());
    expect(dateRangeStart('month', now)).toBe(new Date(2026, 5, 1).getTime());
  });
  it('periodFilterStart is a rolling window', () => {
    expect(periodFilterStart('all', now)).toBe(0);
    expect(periodFilterStart('7d', now)).toBe(now.getTime() - 7 * 86_400_000);
  });
});

describe('limitGroups', () => {
  it('cuts in display order and counts the hidden files', () => {
    const groups = groupByTime([fileAt('a', at(24)), fileAt('b', at(24, 9)), fileAt('c', at(23))], now);
    const { groups: out, hidden } = limitGroups(groups, 2);
    expect(out.map((g) => g.files.length)).toEqual([2]);
    expect(hidden).toBe(1);
  });
});
