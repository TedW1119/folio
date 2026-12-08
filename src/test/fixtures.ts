import type { CashFlow, Trade } from '../domain/types';

let n = 0;

export function makeTrade(p: Partial<Trade> = {}): Trade {
  n += 1;
  return {
    id: `t${n}`,
    accountId: 'a1',
    side: 'BUY',
    ticker: 'VFV.TO',
    currency: 'CAD',
    shares: 10,
    price: 100,
    fee: 0,
    executedAt: '2026-01-05T10:00',
    ...p,
  };
}

export function makeFlow(p: Partial<CashFlow> = {}): CashFlow {
  n += 1;
  return {
    id: `c${n}`,
    accountId: 'a1',
    kind: 'DEPOSIT',
    amountCad: 1000,
    date: '2026-02-01',
    ...p,
  };
}
