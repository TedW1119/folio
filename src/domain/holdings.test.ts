import { describe, expect, it } from 'vitest';
import { makeTrade } from '../test/fixtures';
import type { Price } from './types';
import { computeHoldings, portfolioTotals, sharesHeldAt, toCad, valueHolding } from './holdings';

const price = (ticker: string, p: number, currency: 'CAD' | 'USD' = 'CAD'): Price => ({
  ticker, currency, price: p, updatedAt: '2026-12-01T00:00:00.000Z',
});

describe('computeHoldings', () => {
  it('includes fees in average cost', () => {
    const [h] = computeHoldings([makeTrade({ shares: 10, price: 100, fee: 5 })]);
    expect(h.shares).toBe(10);
    expect(h.totalCost).toBe(1005);
    expect(h.avgCost).toBeCloseTo(100.5);
  });

  it('averages buys and realizes gains on partial sells', () => {
    const [h] = computeHoldings([
      makeTrade({ shares: 10, price: 100, executedAt: '2026-01-01T10:00' }),
      makeTrade({ shares: 10, price: 120, executedAt: '2026-01-02T10:00' }),
      makeTrade({ side: 'SELL', shares: 5, price: 130, fee: 2, executedAt: '2026-01-03T10:00' }),
    ]);
    expect(h.realized).toBeCloseTo(98); // 650 - 2 - 5*110
    expect(h.shares).toBe(15);
    expect(h.totalCost).toBeCloseTo(1650);
    expect(h.avgCost).toBeCloseTo(110);
  });

  it('resets cost after a full sell, then rebuys fresh', () => {
    const [h] = computeHoldings([
      makeTrade({ shares: 10, price: 10, executedAt: '2026-01-01T10:00' }),
      makeTrade({ side: 'SELL', shares: 10, price: 12, executedAt: '2026-01-02T10:00' }),
      makeTrade({ shares: 5, price: 20, executedAt: '2026-01-03T10:00' }),
    ]);
    expect(h.realized).toBeCloseTo(20);
    expect(h.shares).toBe(5);
    expect(h.avgCost).toBeCloseTo(20);
  });

  it('handles fractional shares down to exactly zero', () => {
    const [h] = computeHoldings([
      makeTrade({ shares: 0.1, price: 3, executedAt: '2026-01-01T10:00' }),
      makeTrade({ shares: 0.1, price: 3, executedAt: '2026-01-01T10:01' }),
      makeTrade({ shares: 0.1, price: 3, executedAt: '2026-01-01T10:02' }),
      makeTrade({ side: 'SELL', shares: 0.3, price: 4, executedAt: '2026-01-02T10:00' }),
    ]);
    expect(h.shares).toBe(0);
    expect(h.totalCost).toBe(0);
    expect(h.realized).toBeCloseTo(0.3);
  });

  it('flags an oversell instead of going negative', () => {
    const [h] = computeHoldings([
      makeTrade({ shares: 5, executedAt: '2026-01-01T10:00' }),
      makeTrade({ side: 'SELL', shares: 6, executedAt: '2026-01-02T10:00' }),
    ]);
    expect(h.invalid).toBe(true);
    expect(h.shares).toBe(5);
  });

  it('replays trades in executedAt order regardless of input order', () => {
    const [h] = computeHoldings([
      makeTrade({ side: 'SELL', shares: 5, price: 10, executedAt: '2026-01-02T10:00' }),
      makeTrade({ shares: 5, price: 8, executedAt: '2026-01-01T10:00' }),
    ]);
    expect(h.invalid).toBe(false);
    expect(h.realized).toBeCloseTo(10);
  });

  it('replays a BUY before a SELL at the same minute, in either input order', () => {
    const buy = makeTrade({ id: 'zzz', shares: 5, price: 8, executedAt: '2026-01-01T10:00' });
    const sell = makeTrade({ id: 'aaa', side: 'SELL', shares: 5, price: 10, executedAt: '2026-01-01T10:00' });
    for (const input of [[buy, sell], [sell, buy]]) {
      const [h] = computeHoldings(input);
      expect(h.invalid).toBe(false);
      expect(h.shares).toBe(0);
      expect(h.realized).toBeCloseTo(10);
      expect(h.trades.map((t) => t.id)).toEqual(['zzz', 'aaa']);
    }
  });

  it('treats HH:mm and HH:mm:00 as the same instant', () => {
    const buy = makeTrade({ id: 'b', shares: 5, executedAt: '2026-01-01T10:00:00' });
    const sell = makeTrade({ id: 'a', side: 'SELL', shares: 5, executedAt: '2026-01-01T10:00' });
    expect(computeHoldings([sell, buy])[0].invalid).toBe(false);
    expect(sharesHeldAt([buy], 'a1', 'VFV.TO', 'CAD', '2026-01-01T10:00')).toBe(5);
    expect(sharesHeldAt([buy], 'a1', 'VFV.TO', 'CAD', '2026-01-01T09:59:59')).toBe(0);
  });

  it('breaks remaining ties by id', () => {
    const a = makeTrade({ id: 'b', executedAt: '2026-01-01T10:00' });
    const b = makeTrade({ id: 'a', executedAt: '2026-01-01T10:00' });
    expect(computeHoldings([a, b])[0].trades.map((t) => t.id)).toEqual(['a', 'b']);
    expect(computeHoldings([b, a])[0].trades.map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('keeps holdings separate per account and currency', () => {
    const hs = computeHoldings([
      makeTrade({ accountId: 'a1', ticker: 'AAPL', currency: 'USD' }),
      makeTrade({ accountId: 'a2', ticker: 'AAPL', currency: 'USD' }),
      makeTrade({ accountId: 'a1', ticker: 'AAPL', currency: 'CAD' }),
    ]);
    expect(hs).toHaveLength(3);
  });
});

describe('valuation', () => {
  it('returns nulls without a price or with a currency mismatch', () => {
    const [h] = computeHoldings([makeTrade()]);
    expect(valueHolding(h, undefined)).toEqual({ marketValue: null, unrealized: null, unrealizedPct: null });
    expect(valueHolding(h, price('VFV.TO', 110, 'USD')).marketValue).toBeNull();
  });

  it('computes market value and unrealized gain', () => {
    const [h] = computeHoldings([makeTrade({ shares: 10, price: 100 })]);
    const v = valueHolding(h, price('VFV.TO', 110));
    expect(v.marketValue).toBe(1100);
    expect(v.unrealized).toBe(100);
    expect(v.unrealizedPct).toBeCloseTo(0.1);
  });

  it('converts USD to CAD', () => {
    expect(toCad(100, 'USD', 1.4)).toBeCloseTo(140);
    expect(toCad(100, 'CAD', 1.4)).toBe(100);
  });

  it('totals in CAD, counting unpriced holdings at cost', () => {
    const hs = computeHoldings([
      makeTrade({ ticker: 'VFV.TO', shares: 10, price: 100 }),
      makeTrade({ ticker: 'AAPL', currency: 'USD', shares: 2, price: 200 }),
      makeTrade({ ticker: 'XEQT.TO', shares: 1, price: 30 }),
    ]);
    const prices = new Map([
      ['VFV.TO', price('VFV.TO', 110)],
      ['AAPL', price('AAPL', 250, 'USD')],
    ]);
    const t = portfolioTotals(hs, prices, 1.4);
    expect(t.valueCad).toBeCloseTo(1100 + 700 + 30);
    expect(t.unrealizedCad).toBeCloseTo(100 + 140);
    expect(t.unrealizedPct).toBeCloseTo(240 / 1560);
    expect(t.unpricedCount).toBe(1);
  });
});

describe('sharesHeldAt', () => {
  it('counts only earlier trades and can exclude the trade being edited', () => {
    const trades = [
      makeTrade({ id: 'b1', shares: 10, executedAt: '2026-01-01T10:00' }),
      makeTrade({ id: 's1', side: 'SELL', shares: 4, executedAt: '2026-02-01T10:00' }),
      makeTrade({ id: 'b2', shares: 1, executedAt: '2026-03-01T10:00' }),
    ];
    expect(sharesHeldAt(trades, 'a1', 'VFV.TO', 'CAD', '2026-02-15T00:00')).toBe(6);
    expect(sharesHeldAt(trades, 'a1', 'VFV.TO', 'CAD', '2026-02-15T00:00', 's1')).toBe(10);
    expect(sharesHeldAt(trades, 'a1', 'AAPL', 'USD', '2026-12-01T00:00')).toBe(0);
  });
});

describe('per-sale gains', () => {
  it('records each sale’s proceeds, cost basis, gain and percentage', () => {
    const [h] = computeHoldings([
      makeTrade({ id: 'b1', shares: 10, price: 100, executedAt: '2026-01-01T10:00' }),
      makeTrade({ id: 'b2', shares: 10, price: 120, executedAt: '2026-01-02T10:00' }),
      makeTrade({ id: 's1', side: 'SELL', shares: 5, price: 130, fee: 2, executedAt: '2026-01-03T10:00' }),
      makeTrade({ id: 's2', side: 'SELL', shares: 15, price: 99, executedAt: '2026-01-04T10:00' }),
    ]);
    expect(h.sales).toHaveLength(2);
    const [a, b] = h.sales;
    expect(a.tradeId).toBe('s1');
    expect(a.costBasis).toBeCloseTo(550);
    expect(a.proceeds).toBeCloseTo(648);
    expect(a.gain).toBeCloseTo(98);
    expect(a.gainPct).toBeCloseTo(98 / 550);
    expect(b.gain).toBeCloseTo(15 * 99 - 1650);
    expect(h.realizedCost).toBeCloseTo(2200);
    expect(h.realizedPct).toBeCloseTo(h.realized / 2200);
  });

  it('has no realized percentage before anything is sold', () => {
    const [h] = computeHoldings([makeTrade()]);
    expect(h.sales).toEqual([]);
    expect(h.realizedPct).toBeNull();
  });
});
