import type { Currency, Price, Trade } from './types';

export const EPS = 1e-9;

/** One sell, priced against the average cost at the time. */
export interface Sale {
  tradeId: string;
  proceeds: number; // shares × price − fee
  costBasis: number; // average cost × shares
  gain: number;
  gainPct: number | null;
}

export interface Holding {
  key: string;
  accountId: string;
  ticker: string;
  currency: Currency;
  shares: number;
  totalCost: number; // book cost incl. fees, trade currency
  avgCost: number;
  realized: number; // trade currency
  realizedCost: number; // total cost basis of everything sold
  realizedPct: number | null; // realized / realizedCost
  sales: Sale[]; // chronological
  invalid: boolean; // a sell exceeded shares held
  trades: Trade[]; // chronological
}

export const holdingKey = (accountId: string, ticker: string, currency: Currency): string =>
  `${accountId}|${ticker}|${currency}`;

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** "YYYY-MM-DDTHH:mm" and "YYYY-MM-DDTHH:mm:ss" normalized to comparable "…:ss" form. */
export const timeKey = (executedAt: string): string => (executedAt.length === 16 ? `${executedAt}:00` : executedAt);

/** Chronological replay order: executedAt, then BUY before SELL at the same time, then id. */
export function compareTrades(a: Trade, b: Trade): number {
  return cmp(timeKey(a.executedAt), timeKey(b.executedAt)) || (a.side === b.side ? 0 : a.side === 'BUY' ? -1 : 1) || cmp(a.id, b.id);
}

export function computeHoldings(trades: Trade[]): Holding[] {
  const sorted = [...trades].sort(compareTrades);
  const byKey = new Map<string, Holding>();
  for (const t of sorted) {
    const key = holdingKey(t.accountId, t.ticker, t.currency);
    let h = byKey.get(key);
    if (!h) {
      h = {
        key, accountId: t.accountId, ticker: t.ticker, currency: t.currency,
        shares: 0, totalCost: 0, avgCost: 0, realized: 0, realizedCost: 0, realizedPct: null, sales: [], invalid: false, trades: [],
      };
      byKey.set(key, h);
    }
    h.trades.push(t);
    if (t.side === 'BUY') {
      h.totalCost += t.shares * t.price + t.fee;
      h.shares += t.shares;
    } else if (t.shares > h.shares + EPS) {
      h.invalid = true;
    } else {
      const avg = h.shares > EPS ? h.totalCost / h.shares : 0;
      const costBasis = avg * t.shares;
      const proceeds = t.shares * t.price - t.fee;
      const gain = proceeds - costBasis;
      h.sales.push({ tradeId: t.id, proceeds, costBasis, gain, gainPct: costBasis > EPS ? gain / costBasis : null });
      h.realizedCost += costBasis;
      h.realizedPct = h.realizedCost > EPS ? (h.realized + gain) / h.realizedCost : null;
      h.realized += gain;
      h.totalCost -= avg * t.shares;
      h.shares -= t.shares;
      if (h.shares <= EPS) {
        h.shares = 0;
        h.totalCost = 0;
      }
    }
    h.avgCost = h.shares > EPS ? h.totalCost / h.shares : 0;
  }
  return [...byKey.values()];
}

export function sharesHeldAt(
  trades: Trade[], accountId: string, ticker: string, currency: Currency, at: string, excludeId?: string,
): number {
  const key = holdingKey(accountId, ticker, currency);
  const atKey = timeKey(at);
  const relevant = trades.filter(
    (t) => t.id !== excludeId && timeKey(t.executedAt) <= atKey && holdingKey(t.accountId, t.ticker, t.currency) === key,
  );
  return computeHoldings(relevant)[0]?.shares ?? 0;
}

export interface Valuation {
  marketValue: number | null;
  unrealized: number | null;
  unrealizedPct: number | null;
}

export function valueHolding(h: Holding, price: Price | undefined): Valuation {
  if (!price || price.currency !== h.currency) return { marketValue: null, unrealized: null, unrealizedPct: null };
  const marketValue = h.shares * price.price;
  const unrealized = marketValue - h.totalCost;
  return { marketValue, unrealized, unrealizedPct: h.totalCost > EPS ? unrealized / h.totalCost : null };
}

export const toCad = (amount: number, currency: Currency, usdCadRate: number): number =>
  currency === 'USD' ? amount * usdCadRate : amount;

export interface PortfolioTotals {
  valueCad: number; // priced at market + unpriced at cost
  costCad: number;
  unrealizedCad: number; // priced holdings only
  unrealizedPct: number | null;
  realizedCad: number;
  unpricedCount: number;
}

export function portfolioTotals(holdings: Holding[], prices: Map<string, Price>, usdCadRate: number): PortfolioTotals {
  let valueCad = 0, costCad = 0, unrealizedCad = 0, pricedCost = 0, realizedCad = 0, unpricedCount = 0;
  for (const h of holdings) {
    realizedCad += toCad(h.realized, h.currency, usdCadRate);
    if (h.shares <= EPS) continue;
    const cost = toCad(h.totalCost, h.currency, usdCadRate);
    costCad += cost;
    const v = valueHolding(h, prices.get(h.ticker));
    if (v.marketValue === null || v.unrealized === null) {
      unpricedCount += 1;
      valueCad += cost;
    } else {
      valueCad += toCad(v.marketValue, h.currency, usdCadRate);
      unrealizedCad += toCad(v.unrealized, h.currency, usdCadRate);
      pricedCost += cost;
    }
  }
  return {
    valueCad, costCad, unrealizedCad, realizedCad, unpricedCount,
    unrealizedPct: pricedCost > EPS ? unrealizedCad / pricedCost : null,
  };
}
