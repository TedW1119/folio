import type { Currency, Trade } from './types';

export interface StockSummary {
  key: string;
  ticker: string;
  currency: Currency;
  sharesBought: number;
  avgBuy: number; // (shares × price + fees) / shares bought
  sharesSold: number;
  avgSell: number | null; // (shares × price − fees) / shares sold
  changePct: number | null; // avgSell vs avgBuy
  gain: number | null; // shares sold × (avgSell − avgBuy), same basis as changePct
  lastTradeAt: string;
}

/** One line per symbol (and currency) across every account: what you paid on average and what you sold for. */
export function summarizeStocks(trades: Trade[]): StockSummary[] {
  const acc = new Map<string, { ticker: string; currency: Currency; bq: number; bc: number; sq: number; sp: number; last: string }>();
  for (const t of trades) {
    const key = `${t.ticker}|${t.currency}`;
    const a = acc.get(key) ?? { ticker: t.ticker, currency: t.currency, bq: 0, bc: 0, sq: 0, sp: 0, last: '' };
    if (t.side === 'BUY') { a.bq += t.shares; a.bc += t.shares * t.price + t.fee; }
    else { a.sq += t.shares; a.sp += t.shares * t.price - t.fee; }
    if (t.executedAt > a.last) a.last = t.executedAt;
    acc.set(key, a);
  }
  return [...acc.entries()]
    .map(([key, a]) => {
      const avgBuy = a.bq > 0 ? a.bc / a.bq : 0;
      const avgSell = a.sq > 0 ? a.sp / a.sq : null;
      return {
        key, ticker: a.ticker, currency: a.currency, sharesBought: a.bq, avgBuy, sharesSold: a.sq, avgSell,
        changePct: avgSell !== null && avgBuy > 0 ? avgSell / avgBuy - 1 : null,
        gain: avgSell !== null ? a.sq * (avgSell - avgBuy) : null, lastTradeAt: a.last,
      };
    })
    .sort((x, y) => (x.lastTradeAt < y.lastTradeAt ? 1 : x.lastTradeAt > y.lastTradeAt ? -1 : x.ticker.localeCompare(y.ticker)));
}
