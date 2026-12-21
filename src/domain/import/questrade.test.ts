import { describe, expect, it } from 'vitest';
import { qtXlsx, type QtRow } from '../../test/brokerFixtures';
import { parseCsv, toRecords } from './csv';
import { parseBrokerFile } from './detect';
import { parseQuestrade, qtDate } from './questrade';

const rows: QtRow[] = [
  { date: '2026-02-03', action: 'CON', description: 'CONT 0000000001', net: '1000.00', activity: 'Deposits' },
  { date: '2026-02-04', action: 'Buy', symbol: 'DLR.TO', description: 'GLOBAL X US DLR', quantity: '50.00000', price: '13.00000000',
    commission: '-4.95', net: '-654.95', activity: 'Trades' },
  { date: '2026-02-04', action: 'Buy', symbol: 'TSTQ', description: 'TEST CORP', quantity: '2.00000', price: '20.00000000', currency: 'USD',
    commission: '0.00', net: '-40.00', activity: 'Trades' },
  // Journal DLR.TO -> DLR.U: outgoing leg (ignored), incoming leg with the USD book value.
  { date: '2026-02-05', action: 'BRW', symbol: 'DLR', description: 'GLOBAL X US DLR JOURNAL POSITION TO USD', quantity: '-50.00000', activity: 'Other' },
  { date: '2026-02-05', action: 'BRW', symbol: 'DLR', description: 'GLOBAL X US DLR JOURNAL POSITION FROM CAD BOOK VALUE: $480.00 CNV@1.36',
    quantity: '50.00000', currency: 'USD', activity: 'Other' },
  { date: '2026-02-06', action: 'Sell', symbol: 'G036247', description: 'GLOBAL X US DLR', quantity: '-20.00000', price: '10.00000000',
    currency: 'USD', commission: '-4.95', net: '195.05', activity: 'Trades' },
  // Journal DLR.U -> DLR.TO, with the journal fee and HST added to the CAD leg.
  { date: '2026-02-09', action: 'BRW', symbol: 'DLR', description: 'GLOBAL X US DLR JOURNAL POSITION TO CAD', quantity: '-30.00000', currency: 'USD', activity: 'Other' },
  { date: '2026-02-09', action: 'BRW', symbol: 'DLR', description: 'GLOBAL X US DLR JOURNAL POSITION FROM USD BOOK VALUE: $1,234.50 CNV@0.73',
    quantity: '30.00000', activity: 'Other' },
  { date: '2026-02-09', action: 'FCH', description: 'JOURNAL POSITION FEE', net: '-5.00', activity: 'Fees and rebates' },
  { date: '2026-02-09', action: 'FCH', description: 'JOURNAL POSITION HST', net: '-0.65', activity: 'Fees and rebates' },
  { date: '2026-02-10', action: 'WDR', description: 'Deregistration', net: '-100.00', activity: 'Withdrawals' },
  { date: '2026-02-11', action: 'DIV', symbol: 'T000001', description: 'TEST CORP CASH DIV', net: '1.00', currency: 'USD', activity: 'Dividends' },
  { date: '2026-02-11', action: 'FXT', description: 'AUTO CONV', net: '10.00', activity: 'FX conversion' },
  { date: '2026-02-11', action: 'FCH', description: 'PLUS PLAN FEE', net: '-9.99', activity: 'Fees and rebates' },
  { date: '2026-02-11', action: 'LFJ', description: 'STOCK LENDING', net: '0.10', activity: 'Other' },
];

describe('Questrade import', () => {
  it('reads an .xlsx export (t="str", shared and inline strings all work)', () => {
    for (const mode of ['str', 'shared', 'inline'] as const) {
      const p = parseBrokerFile(qtXlsx(rows, mode));
      expect(p.broker).toBe('Questrade');
      expect(p.accounts).toEqual([{ ref: 'qt:99990001', broker: 'Questrade', label: 'Questrade Individual TFSA ending …01', type: 'TFSA' }]);
      expect(p.trades).toHaveLength(7);
    }
  });

  it('maps deposits, withdrawals, trades and both currency journals like the original import', () => {
    const p = parseBrokerFile(qtXlsx(rows));
    expect(p.flows).toEqual([
      { ref: 'qt:99990001', kind: 'DEPOSIT', amountCad: 1000, date: '2026-02-03', note: 'Contribution' },
      { ref: 'qt:99990001', kind: 'WITHDRAWAL', amountCad: 100, date: '2026-02-10', note: 'Deregistration' },
    ]);
    expect(p.trades.map((t) => [t.side, t.ticker, t.currency, t.shares, t.price, t.fee, t.executedAt])).toEqual([
      ['BUY', 'DLR.TO', 'CAD', 50, 13, 4.95, '2026-02-04T09:30'],
      ['BUY', 'TSTQ', 'USD', 2, 20, 0, '2026-02-04T09:30'],
      ['SELL', 'DLR.TO', 'CAD', 50, 13.099, 0, '2026-02-05T16:00'],
      ['BUY', 'DLR.U.TO', 'USD', 50, 9.6, 0, '2026-02-05T16:00'],
      ['SELL', 'DLR.U.TO', 'USD', 20, 10, 4.95, '2026-02-06T09:30'],
      ['SELL', 'DLR.U.TO', 'USD', 30, 9.6, 0, '2026-02-09T16:00'],
      ['BUY', 'DLR.TO', 'CAD', 30, 41.15, 5.65, '2026-02-09T16:00'],
    ]);
    expect(p.trades[6].note).toBe('From DLR.U at book value; journal fee $5.65 CAD');
    expect(p.untracked).toBe(4);
    // Same-day order: journals and other rows (securities lending) come before dividends, conversions and fees.
    expect(p.untrackedKinds).toEqual(['securities lending', 'dividends', 'currency conversions', 'fees']);
  });

  it('reads the same columns from CSV, and Excel date serials', () => {
    const csv = [
      'Transaction Date,Settlement Date,Action,Symbol,Description,Quantity,Price,Gross Amount,Commission,Net Amount,Currency,Account #,Activity Type,Account Type',
      '46056,46056,CON,,CONT 1,0,0,0,0,500.00,CAD,99990002,Deposits,Individual margin',
    ].join('\n');
    const p = parseQuestrade(toRecords(parseCsv(csv)));
    expect(p.accounts[0].type).toBe('NONREG');
    expect(p.flows[0]).toMatchObject({ date: '2026-02-03', amountCad: 500 });
    expect(qtDate('2/3/2026')).toBe('2026-02-03');
  });

  it('reports a broken workbook clearly', () => {
    const bad = new Uint8Array([0x50, 0x4b, 1, 2, 3]);
    expect(() => parseBrokerFile(bad)).toThrow('This file isn’t a valid Excel workbook.');
  });
});
