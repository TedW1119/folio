import { describe, expect, it } from 'vitest';
import type { CashFlow, Trade } from '../types';
import { planImport } from './plan';
import type { BrokerParse, ImportFlow, ImportTrade } from './types';

const REF = 'ws:TESTTFSA01CAD';
const buy = (p: Partial<ImportTrade> = {}): ImportTrade =>
  ({ ref: REF, side: 'BUY', ticker: 'ZZZQ', currency: 'USD', shares: 2, price: 10, fee: 0, executedAt: '2026-01-05T10:00', ...p });
const dep = (p: Partial<ImportFlow> = {}): ImportFlow => ({ ref: REF, kind: 'DEPOSIT', amountCad: 100, date: '2026-01-02', ...p });
const parse = (trades: ImportTrade[], flows: ImportFlow[] = []): BrokerParse => ({
  broker: 'Wealthsimple', accounts: [{ ref: REF, broker: 'Wealthsimple', label: 'x', type: 'TFSA' }], trades, flows, untracked: 0, untrackedKinds: [],
});
const map = { [REF]: 'A1' };
const none = { trades: [] as Trade[], cashFlows: [] as CashFlow[] };

describe('import plan', () => {
  it('adds everything new with stable ids, and a re-import adds nothing', () => {
    const p = parse([buy()], [dep()]);
    const first = planImport(p, map, none);
    expect(first.trades).toHaveLength(1);
    expect(first.flows).toHaveLength(1);
    expect(first.trades[0].id).toMatch(/^imp:ws:TESTTFSA01CAD:[0-9a-f]{8}:0$/);
    expect(first.trades[0].accountId).toBe('A1');
    expect(planImport(p, map, none).trades[0].id).toBe(first.trades[0].id);

    const again = planImport(p, map, { trades: first.trades, cashFlows: first.flows });
    expect(again).toMatchObject({ trades: [], flows: [], existing: 2 });
  });

  it('treats identical same-day rows as separate items, each imported once', () => {
    const p = parse([buy(), buy({ executedAt: '2026-01-05T15:00' })], [dep(), dep()]);
    const first = planImport(p, map, none);
    expect(first.trades.map((t) => t.id.slice(-2))).toEqual([':0', ':1']);
    expect(first.flows).toHaveLength(2);
    // Folio already has one of each: only the second occurrence is new.
    const partial = planImport(p, map, { trades: [first.trades[0]], cashFlows: [first.flows[0]] });
    expect(partial.trades).toHaveLength(1);
    expect(partial.flows).toHaveLength(1);
    expect(partial.existing).toBe(2);
  });

  it('matches records made by the original script (other ids, different journal price) by content', () => {
    const existing: Trade = { id: 'tr0001', accountId: 'A1', side: 'BUY', ticker: 'ZZZQ', currency: 'USD', shares: 2.00000004, price: 9.87,
      fee: 1, executedAt: '2026-01-05T09:30' };
    const flow: CashFlow = { id: 'cf0001', accountId: 'A1', kind: 'DEPOSIT', amountCad: 100.001, date: '2026-01-02', note: 'Deposit' };
    expect(planImport(parse([buy()], [dep()]), map, { trades: [existing], cashFlows: [flow] })).toMatchObject({ trades: [], flows: [], existing: 2 });
    // A different account, date, side, ticker, currency, share count or amount is a different record.
    for (const change of [{ executedAt: '2026-01-06T10:00' }, { side: 'SELL' as const }, { ticker: 'ZZZR' }, { currency: 'CAD' as const }, { shares: 2.001 }]) {
      expect(planImport(parse([{ ...buy(), ...change }, buy()]), map, { trades: [existing], cashFlows: [] }).trades).toHaveLength(1);
    }
    expect(planImport(parse([], [dep({ amountCad: 100.02 })]), map, { trades: [], cashFlows: [flow] }).flows).toHaveLength(1);
    expect(planImport(parse([buy()]), { [REF]: 'A2' }, { trades: [existing], cashFlows: [] }).trades).toHaveLength(1);
  });

  it('skips a sale that would sell more than is held, counting existing and imported buys', () => {
    const p = parse([
      buy({ side: 'SELL', ticker: 'OLDX', shares: 1, executedAt: '2026-01-01T10:00' }),
      buy({ shares: 2 }),
      buy({ side: 'SELL', shares: 2, executedAt: '2026-01-06T10:00' }),
    ]);
    const plan = planImport(p, map, none);
    expect(plan.trades.map((t) => `${t.side} ${t.ticker}`)).toEqual(['BUY ZZZQ', 'SELL ZZZQ']);
    expect(plan.skipped).toEqual([{ reason: 'no matching buy', trade: p.trades[0] }]);

    // A sale of shares bought before (already in Folio) is fine.
    const held: Trade = { id: 'tr9', accountId: 'A1', side: 'BUY', ticker: 'OLDX', currency: 'USD', shares: 1, price: 5, fee: 0, executedAt: '2025-12-01T10:00' };
    expect(planImport(p, map, { trades: [held], cashFlows: [] }).skipped).toEqual([]);
  });

  it('ignores broker accounts that are not mapped', () => {
    expect(planImport(parse([buy()], [dep()]), {}, none)).toMatchObject({ trades: [], flows: [], existing: 0 });
  });
});
