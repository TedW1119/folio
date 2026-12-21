import { describe, expect, it } from 'vitest';
import { wsCsv, type WsRow } from '../../test/brokerFixtures';
import { parseBrokerFile } from './detect';
import { optionTicker } from './wealthsimple';

const parse = (rows: WsRow[]) => parseBrokerFile(new TextEncoder().encode(wsCsv(rows)));

describe('Wealthsimple import', () => {
  it('reads accounts and maps their types', () => {
    const p = parse([
      { date: '2026-01-02', activity: 'MoneyMovement', sub: 'EFT', description: 'Deposit', net: '100' },
      { date: '2026-01-02', account: 'TESTNR0001CAD', type: 'Non-registered', activity: 'MoneyMovement', sub: 'EFT', description: 'Deposit', net: '5' },
    ]);
    expect(p.broker).toBe('Wealthsimple');
    expect(p.accounts).toEqual([
      { ref: 'ws:TESTTFSA01CAD', broker: 'Wealthsimple', label: 'Wealthsimple TFSA ending …01', type: 'TFSA' },
      { ref: 'ws:TESTNR0001CAD', broker: 'Wealthsimple', label: 'Wealthsimple Non-registered ending …01', type: 'NONREG' },
    ]);
  });

  it('turns money movements into deposits and withdrawals; "executed at" overrides the date', () => {
    const p = parse([
      { date: '2026-03-04', activity: 'MoneyMovement', sub: 'EFT', description: 'Deposit (executed at 2026-03-02)', net: '250.5' },
      { date: '2026-03-05', activity: 'MoneyMovement', sub: 'EFT', description: 'Withdrawal', net: '-40' },
      { date: '2026-03-06', activity: 'MoneyMovement', sub: 'E_TRFIN', description: '', net: '12.5' },
    ]);
    expect(p.flows).toEqual([
      { ref: 'ws:TESTTFSA01CAD', kind: 'DEPOSIT', amountCad: 250.5, date: '2026-03-02', note: 'Deposit' },
      { ref: 'ws:TESTTFSA01CAD', kind: 'WITHDRAWAL', amountCad: 40, date: '2026-03-05', note: 'Withdrawal' },
      { ref: 'ws:TESTTFSA01CAD', kind: 'DEPOSIT', amountCad: 12.5, date: '2026-03-06' },
    ]);
  });

  it('keeps transfers only for non-registered accounts', () => {
    const p = parse([
      { date: '2026-01-02', activity: 'MoneyMovement', sub: 'TRANSFER', description: 'Money transfer', net: '-50' },
      { date: '2026-01-02', account: 'TESTNR0001CAD', type: 'Non-registered', activity: 'MoneyMovement', sub: 'TRANSFER', description: 'Money transfer', net: '-50' },
    ]);
    expect(p.flows).toHaveLength(1);
    expect(p.flows[0]).toMatchObject({ ref: 'ws:TESTNR0001CAD', kind: 'WITHDRAWAL', amountCad: 50 });
    expect(p.untracked).toBe(1);
    expect(p.untrackedKinds).toEqual(['transfers between accounts']);
  });

  it('reads trades: USD by currency or FX rate, CAD ticker mapping, DLR.U, time and fees', () => {
    const p = parse([
      { date: '2026-02-01', time: '14:05:09', activity: 'Trade', sub: 'BUY', symbol: 'VFV', currency: 'CAD', quantity: '2', price: '100.5', commission: '0',
        description: 'VFV - S&P ETF: Bought 2 shares (executed at 2026-01-30)' },
      { date: '2026-02-02', activity: 'Trade', sub: 'BUY', symbol: 'ZZZQ', currency: 'CAD', quantity: '3', price: '10', commission: '1',
        description: 'ZZZQ - Test Co: Bought 3 shares, FX Rate: 1.4' },
      { date: '2026-02-03', activity: 'Trade', sub: 'SELL', symbol: 'ZZZQ', currency: 'USD', quantity: '-1', price: '12', commission: '0',
        description: 'ZZZQ - Test Co: Sold 1 share' },
      { date: '2026-02-04', activity: 'Trade', sub: 'BUY', symbol: 'META', currency: 'CAD', quantity: '1', price: '30', commission: '0', description: 'CDR' },
      { date: '2026-02-05', activity: 'Trade', sub: 'BUY', symbol: 'DLR.U', currency: 'USD', quantity: '5', price: '10', commission: '0', description: 'FX Rate: 1.3' },
      { date: '2026-02-06', activity: 'Trade', sub: 'BUY', symbol: 'QQQX', currency: 'CAD', quantity: '1', price: '9', commission: '0', description: 'Bought' },
    ]);
    expect(p.trades.map((t) => [t.side, t.ticker, t.currency, t.shares, t.price, t.fee, t.executedAt])).toEqual([
      ['BUY', 'VFV.TO', 'CAD', 2, 100.5, 0, '2026-01-30T14:05'],
      ['BUY', 'ZZZQ', 'USD', 3, 10, 1, '2026-02-02T10:00'],
      ['SELL', 'ZZZQ', 'USD', 1, 12, 0, '2026-02-03T10:00'],
      ['BUY', 'META.NE', 'CAD', 1, 30, 0, '2026-02-04T10:00'],
      ['BUY', 'DLR.U.TO', 'USD', 5, 10, 0, '2026-02-05T10:00'],
      ['BUY', 'QQQX', 'CAD', 1, 9, 0, '2026-02-06T10:00'],
    ]);
  });

  it('names option contracts and records expiries as worthless sales', () => {
    expect(optionTicker('ABCD  270115C00042500')).toBe('ABCD 01/15/27 $42.5C');
    expect(optionTicker('ABCD  270115P00060000')).toBe('ABCD 01/15/27 $60P');
    const p = parse([
      { date: '2026-04-01', activity: 'Trade', sub: 'BUY', symbol: 'ABCD  270115C00042500', currency: 'USD', quantity: '1', price: '150', commission: '0',
        description: 'ABCD  270115C00042500: Bought 1 contract, FX Rate: 1.4' },
      { date: '2027-01-15', activity: 'OptionExpiry', symbol: 'ABCD  270115C00042500', currency: '', quantity: '-1',
        description: 'ABCD  270115C00042500: Expired 1 contract (executed at 2027-01-15)' },
    ]);
    expect(p.trades[1]).toEqual({
      ref: 'ws:TESTTFSA01CAD', side: 'SELL', ticker: 'ABCD 01/15/27 $42.5C', currency: 'USD', shares: 1, price: 0, fee: 0,
      executedAt: '2027-01-15T10:00', note: 'Expired worthless',
    });
  });

  it('turns a DLR -> DLR.U listing swap into two legs at book value, using the next DLR.U FX rate', () => {
    const p = parse([
      { date: '2026-05-01', activity: 'Trade', sub: 'BUY', symbol: 'DLR', currency: 'CAD', quantity: '10', price: '13', commission: '0', description: 'Bought' },
      { date: '2026-05-01', activity: 'Trade', sub: 'BUY', symbol: 'DLR', currency: 'CAD', quantity: '10', price: '14', commission: '0', description: 'Bought' },
      { date: '2026-05-04', time: '09:00:00', activity: 'ListingSwap', symbol: 'DLR', currency: '', quantity: '-20' },
      { date: '2026-05-04', time: '09:00:00', activity: 'ListingSwap', symbol: 'DLR.U', currency: '', quantity: '20' },
      { date: '2026-05-04', time: '09:00:00', activity: 'ListingSwap', symbol: '', currency: 'CAD', quantity: '-9.99', net: '-9.99' },
      { date: '2026-05-06', activity: 'Trade', sub: 'SELL', symbol: 'DLR.U', currency: 'USD', quantity: '-20', price: '10', commission: '0',
        description: 'DLR.U: Sold 20 shares, FX Rate: 1.35' },
    ]);
    const [sell, buy] = p.trades.slice(2, 4);
    expect(sell).toMatchObject({ side: 'SELL', ticker: 'DLR.TO', currency: 'CAD', shares: 20, price: 13.5, fee: 0, executedAt: '2026-05-04T09:30' });
    expect(buy).toMatchObject({ side: 'BUY', ticker: 'DLR.U.TO', currency: 'USD', shares: 20, price: 10, fee: 7.4, executedAt: '2026-05-04T09:30',
      note: 'From DLR at book value, FX 1.35; journal fee $9.99 CAD' });
  });

  it('counts interest, dividends, tax, fees and FX conversions as not tracked', () => {
    const p = parse(['Interest', 'Dividend', 'Tax', 'Fee', 'FxExchange'].map((activity) => ({ date: '2026-06-01', activity, net: '1' })));
    expect(p.trades).toEqual([]);
    expect(p.flows).toEqual([]);
    expect(p.untracked).toBe(5);
    expect(p.untrackedKinds).toEqual(['interest', 'dividends', 'taxes', 'fees', 'currency conversions']);
  });

  it('rejects files it does not recognize', () => {
    expect(() => parseBrokerFile(new TextEncoder().encode('a,b\n1,2\n'))).toThrow('Folio can’t read this file.');
  });
});
