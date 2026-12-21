import { describe, expect, it } from 'vitest';
import { makeTrade } from '../test/fixtures';
import { summarizeStocks } from './stocks';

describe('summarizeStocks', () => {
  it('averages buys and sells per symbol across accounts, fees included', () => {
    const [s] = summarizeStocks([
      makeTrade({ accountId: 'a1', ticker: 'NOW', currency: 'USD', shares: 10, price: 100, fee: 10, executedAt: '2026-01-01T10:00' }),
      makeTrade({ accountId: 'a2', ticker: 'NOW', currency: 'USD', shares: 10, price: 120, executedAt: '2026-02-01T10:00' }),
      makeTrade({ accountId: 'a1', ticker: 'NOW', currency: 'USD', side: 'SELL', shares: 10, price: 130, fee: 5, executedAt: '2026-03-01T10:00' }),
    ]);
    expect(s.ticker).toBe('NOW');
    expect(s.sharesBought).toBe(20);
    expect(s.avgBuy).toBeCloseTo(2210 / 20);
    expect(s.sharesSold).toBe(10);
    expect(s.avgSell).toBeCloseTo(1295 / 10);
    expect(s.changePct).toBeCloseTo(129.5 / 110.5 - 1);
    expect(s.gain).toBeCloseTo(10 * (129.5 - 110.5));
    expect(s.lastTradeAt).toBe('2026-03-01T10:00');
  });

  it('leaves sell numbers empty for stocks never sold, and keeps currencies apart', () => {
    const list = summarizeStocks([
      makeTrade({ ticker: 'AMZN', currency: 'USD', executedAt: '2026-01-01T10:00' }),
      makeTrade({ ticker: 'AMZN', currency: 'CAD', executedAt: '2026-01-02T10:00' }),
    ]);
    expect(list).toHaveLength(2);
    expect(list.every((s) => s.avgSell === null && s.changePct === null && s.gain === null)).toBe(true);
  });

  it('lists the most recently traded stock first', () => {
    const list = summarizeStocks([
      makeTrade({ ticker: 'OLD', executedAt: '2025-01-01T10:00' }),
      makeTrade({ ticker: 'NEW', executedAt: '2026-06-01T10:00' }),
    ]);
    expect(list.map((s) => s.ticker)).toEqual(['NEW', 'OLD']);
  });
});
