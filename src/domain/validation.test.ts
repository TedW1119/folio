import { describe, expect, it } from 'vitest';
import { makeTrade } from '../test/fixtures';
import {
  DATE_RE, DATETIME_RE, draftToCashFlow, draftToTrade, parseAmount, tradeToDraft, validateCash, validateTrade,
  type CashDraft, type TradeDraft,
} from './validation';

const draft = (p: Partial<TradeDraft> = {}): TradeDraft => ({
  accountId: 'a1', side: 'BUY', ticker: 'vfv.to', currency: 'CAD', shares: '10', price: '100',
  fee: '', executedAt: '2026-03-01T10:00', note: '', ...p,
});

const ctx = { trades: [], accountIds: ['a1'] };

describe('parseAmount', () => {
  it('parses numbers with commas and dollar signs', () => {
    expect(parseAmount('1,234.50')).toBe(1234.5);
    expect(parseAmount('$7')).toBe(7);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
  it('treats a single trailing comma with 1-2 digits as a decimal point', () => {
    expect(parseAmount('1,5')).toBe(1.5);
    expect(parseAmount('12,50')).toBe(12.5);
    expect(parseAmount(' $0,99 ')).toBe(0.99);
  });
  it('otherwise treats commas as thousands separators', () => {
    expect(parseAmount('1,500')).toBe(1500);
    expect(parseAmount('1,234,567')).toBe(1234567);
    expect(parseAmount('1,234.50')).toBe(1234.5);
    expect(parseAmount('1,234,50')).toBe(123450);
  });
});

describe('datetime format', () => {
  it('accepts YYYY-MM-DDTHH:mm with optional seconds and rejects trailing junk', () => {
    expect(validateTrade(draft({ executedAt: '2026-03-01T10:00:30' }), ctx)).toEqual({});
    expect(validateTrade(draft({ executedAt: '2026-03-01T10:00junk' }), ctx).executedAt).toBeDefined();
    expect(validateTrade(draft({ executedAt: '2026-03-01T10:00:3' }), ctx).executedAt).toBeDefined();
    expect(DATETIME_RE.test('2026-03-01T10:00')).toBe(true);
    expect(DATE_RE.test('2026-03-01x')).toBe(false);
  });
});

describe('validateTrade', () => {
  it('accepts a valid buy', () => {
    expect(validateTrade(draft(), ctx)).toEqual({});
  });
  it('reports each invalid field', () => {
    const e = validateTrade(draft({ accountId: '', ticker: '!', shares: '0', price: '-1', fee: 'x', executedAt: '' }), ctx);
    expect(Object.keys(e).sort()).toEqual(['accountId', 'executedAt', 'fee', 'price', 'shares', 'ticker']);
  });
  it('blocks selling more than was held at that time', () => {
    const e = validateTrade(draft({ side: 'SELL', ticker: 'AAPL', shares: '5' }), ctx);
    expect(e.shares).toBe('You held 0 shares of AAPL at that time.');
  });
  it('allows a sell covered by earlier buys, excluding the trade being edited', () => {
    const buy = makeTrade({ id: 'b1', shares: 10, executedAt: '2026-01-01T10:00' });
    const sell = makeTrade({ id: 's1', side: 'SELL', shares: 8, executedAt: '2026-02-01T10:00' });
    const d = draft({ side: 'SELL', shares: '9' });
    expect(validateTrade(d, { ...ctx, trades: [buy, sell] }).shares).toBeDefined();
    expect(validateTrade(d, { ...ctx, trades: [buy, sell], editingId: 's1' })).toEqual({});
  });
  it('rejects an account that does not exist', () => {
    expect(validateTrade(draft({ accountId: 'ghost' }), ctx).accountId).toBe('Choose an account.');
  });
});

describe('draft conversion', () => {
  it('normalizes a trade draft', () => {
    const t = draftToTrade(draft({ fee: '1.5', note: '  first buy ' }), 'id1');
    expect(t).toEqual({
      id: 'id1', accountId: 'a1', side: 'BUY', ticker: 'VFV.TO', currency: 'CAD', shares: 10, price: 100,
      fee: 1.5, executedAt: '2026-03-01T10:00', note: 'first buy',
    });
    expect(tradeToDraft(t).ticker).toBe('VFV.TO');
  });
  it('validates and converts cash drafts', () => {
    const c: CashDraft = { accountId: 'a1', kind: 'DEPOSIT', amount: '0', date: '', note: '' };
    expect(Object.keys(validateCash(c, ctx)).sort()).toEqual(['amount', 'date']);
    const ok = { ...c, amount: '500', date: '2026-04-01' };
    expect(validateCash(ok, ctx)).toEqual({});
    expect(validateCash({ ...ok, accountId: 'ghost' }, ctx).accountId).toBe('Choose an account.');
    expect(draftToCashFlow(ok, 'c1')).toEqual({ id: 'c1', accountId: 'a1', kind: 'DEPOSIT', amountCad: 500, date: '2026-04-01' });
  });
});
