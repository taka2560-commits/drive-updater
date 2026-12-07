import { describe, expect, it } from 'vitest';
import { formatActivityLabel, formatBytes, formatDate, formatDateTime, formatRelativeTime, isRecent, toDateKey } from './format';

describe('formatBytes', () => {
  it('uses bytes below 1 KB', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1023)).toBe('1023 B');
  });
  it('scales units and keeps one decimal below 100', () => {
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(150 * 1024 * 1024)).toBe('150 MB');
    expect(formatBytes(2.25 * 1024 ** 3)).toBe('2.3 GB');
    expect(formatBytes(5 * 1024 ** 5)).toBe('5120 TB');
  });
});

describe('dates (local time)', () => {
  const t = new Date(2026, 5, 7, 9, 5).getTime(); // 2026-06-07 09:05 local
  it('formats date, date key and date-time', () => {
    expect(formatDate(t)).toBe('2026-06-07');
    expect(toDateKey(t)).toBe('2026-06-07');
    expect(formatDateTime(t)).toBe('2026-06-07 09:05');
  });
  it('labels activity days with the local weekday', () => {
    expect(formatActivityLabel('2026-06-07', 3)).toBe('6月7日 (日) — 3件');
  });
});

describe('formatRelativeTime', () => {
  const now = new Date(2026, 5, 10, 12, 0).getTime();
  it('covers minutes, hours, days and older dates', () => {
    expect(formatRelativeTime(now - 10_000, now)).toBe('今');
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5分前');
    expect(formatRelativeTime(now - 3 * 3_600_000, now)).toBe('3時間前');
    expect(formatRelativeTime(new Date(2026, 5, 9, 8).getTime(), now)).toBe('昨日');
    expect(formatRelativeTime(new Date(2026, 5, 5, 8).getTime(), now)).toBe('5日前');
    expect(formatRelativeTime(new Date(2026, 0, 2).getTime(), now)).toBe('01-02');
    expect(formatRelativeTime(new Date(2025, 11, 31).getTime(), now)).toBe('2025-12-31');
  });
  it('isRecent is a rolling 24 hours', () => {
    expect(isRecent(now - 23 * 3_600_000, now)).toBe(true);
    expect(isRecent(now - 25 * 3_600_000, now)).toBe(false);
  });
});
