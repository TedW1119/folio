import { describe, expect, it } from 'vitest';
import { formatMoney, formatPercent, formatShares, formatSignedMoney } from './format';

describe('format', () => {
  it('formats money by currency', () => {
    expect(formatMoney(1234.5)).toBe('$1,234.50');
    expect(formatMoney(1234.5, 'USD')).toBe('US$1,234.50');
    expect(formatMoney(-0.001)).toBe('$0.00');
  });
  it('formats signed money with a real minus sign', () => {
    expect(formatSignedMoney(12)).toBe('+$12.00');
    expect(formatSignedMoney(-12)).toBe('−$12.00');
    expect(formatSignedMoney(0)).toBe('$0.00');
  });
  it('formats percent from a ratio', () => {
    expect(formatPercent(0.0321)).toBe('+3.21%');
    expect(formatPercent(-0.5)).toBe('−50.00%');
    expect(formatPercent(0)).toBe('0.00%');
  });
  it('formats fractional shares', () => {
    expect(formatShares(1234.1234567)).toBe('1,234.123457');
    expect(formatShares(10)).toBe('10');
  });
});
