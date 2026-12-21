import { beforeEach, describe, expect, it } from 'vitest';
import type { Account, Trade } from '../domain/types';
import { db } from './db';
import { addAccount, applyBrokerImport, setPrice } from './repo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const trade = (p: Partial<Trade> = {}): Trade => ({
  id: 'imp:ws:TEST:00000001:0', accountId: 'A1', side: 'BUY', ticker: 'ZZZQ', currency: 'USD', shares: 1, price: 10, fee: 0,
  executedAt: '2026-01-05T10:00', ...p,
});

describe('applyBrokerImport', () => {
  it('creates accounts with their broker link, links existing ones, and writes records once', async () => {
    const existing = await addAccount('Wealthsimple TFSA', 'TFSA');
    const created: Account = { id: 'N1', name: 'Wealthsimple FHSA', type: 'FHSA', createdAt: '2026-12-21T00:00:00.000Z', brokerRef: 'ws:TESTF' };
    const write = {
      newAccounts: [created],
      links: [{ accountId: existing.id, brokerRef: 'ws:TESTT' }],
      trades: [trade({ accountId: existing.id })],
      cashFlows: [{ id: 'imp:ws:TESTF:00000002:0', accountId: 'N1', kind: 'DEPOSIT' as const, amountCad: 50, date: '2026-01-02' }],
    };
    expect(await applyBrokerImport(write)).toBe(2);
    expect((await db.accounts.get(existing.id))?.brokerRef).toBe('ws:TESTT');
    expect(await db.accounts.get('N1')).toEqual(created);
    // Same ids again: nothing new (and no duplicate-key failure).
    expect(await applyBrokerImport({ ...write, newAccounts: [] })).toBe(0);
    expect(await db.trades.count()).toBe(1);
  });

  it('moves a broker link to the newly chosen account', async () => {
    const a = await addAccount('Old', 'TFSA');
    const b = await addAccount('New', 'TFSA');
    await applyBrokerImport({ newAccounts: [], links: [{ accountId: a.id, brokerRef: 'qt:TEST1' }], trades: [], cashFlows: [] });
    await applyBrokerImport({ newAccounts: [], links: [{ accountId: b.id, brokerRef: 'qt:TEST1' }], trades: [], cashFlows: [] });
    expect((await db.accounts.get(a.id))?.brokerRef).toBeUndefined();
    expect((await db.accounts.get(b.id))?.brokerRef).toBe('qt:TEST1');
  });

  it('seeds a price for new tickers from the latest imported trade, keeping existing prices', async () => {
    await setPrice('KEEP', 'CAD', 99, new Date('2026-01-01T00:00:00Z'));
    await applyBrokerImport({
      newAccounts: [], links: [], cashFlows: [],
      trades: [
        trade({ id: 't1', price: 10, executedAt: '2026-01-05T10:00' }),
        trade({ id: 't2', price: 12, executedAt: '2026-02-05T10:00' }),
        trade({ id: 't3', price: 0, executedAt: '2026-03-05T10:00', side: 'SELL', note: 'Expired worthless' }),
        trade({ id: 't4', ticker: 'KEEP', currency: 'CAD', price: 1 }),
      ],
    });
    expect((await db.prices.get('ZZZQ'))?.price).toBe(12);
    expect((await db.prices.get('KEEP'))?.price).toBe(99);
  });
});
