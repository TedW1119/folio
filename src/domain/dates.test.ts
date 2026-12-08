import { describe, expect, it } from 'vitest';
import { formatDate, formatMonth, formatShortDate, monthKey, nowLocalDateTime, todayIso, yearOf } from './dates';

describe('dates', () => {
  it('extracts the year', () => {
    expect(yearOf('2026-12-08')).toBe(2026);
    expect(yearOf('2027-01-01T09:30')).toBe(2027);
  });
  it('formats local today and now', () => {
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(nowLocalDateTime(new Date(2026, 0, 5, 9, 7))).toBe('2026-01-05T09:07');
  });
  it('builds month keys and labels', () => {
    expect(monthKey('2026-12-08T10:00')).toBe('2026-12');
    expect(formatMonth('2026-12')).toBe('December 2026');
  });
  it('formats dates', () => {
    expect(formatDate('2026-12-08')).toBe('Dec 8, 2026');
    expect(formatShortDate('2026-12-08T10:00')).toBe('Dec 8');
  });
});
