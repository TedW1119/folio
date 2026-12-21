import { describe, expect, it } from 'vitest';
import { makeFlow, makeTrade } from '../test/fixtures';
import { needsBackup, parseBackup, serializeBackup } from './backup';
import { TFSA_ANNUAL_LIMITS } from './tfsaLimits';
import type { AppData } from './types';

const data: AppData = {
  accounts: [{ id: 'a1', name: 'Wealthsimple TFSA', type: 'TFSA', createdAt: '2026-01-01T00:00:00.000Z' }],
  trades: [makeTrade()],
  cashFlows: [makeFlow()],
  prices: [{ ticker: 'VFV.TO', currency: 'CAD', price: 110, updatedAt: '2026-12-01T00:00:00.000Z' }],
  baselines: [{ type: 'TFSA', roomCad: 10000, asOf: '2026-01-01' }],
  settings: { usdCadRate: 1.38, tfsaAnnualLimits: TFSA_ANNUAL_LIMITS },
};

describe('backup', () => {
  it('round-trips', () => {
    const result = parseBackup(serializeBackup(data, new Date('2026-12-08T12:00:00Z')));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.exportedAt).toBe('2026-12-08T12:00:00.000Z');
      expect(result.data.trades).toEqual(data.trades);
      expect(result.data.settings.usdCadRate).toBe(1.38);
    }
  });

  it('rejects non-JSON, foreign files, and other versions', () => {
    expect(parseBackup('nope')).toEqual({ ok: false, error: 'This file isn’t valid JSON. Choose a Folio backup file.' });
    expect(parseBackup('{"hello":1}')).toEqual({ ok: false, error: 'This file isn’t a Folio backup.' });
    const v2 = JSON.stringify({ ...JSON.parse(serializeBackup(data)), version: 2 });
    expect(parseBackup(v2)).toEqual({ ok: false, error: 'This backup uses version 2, but this app reads version 1.' });
  });

  it('rejects missing lists and invalid items', () => {
    const missing = JSON.parse(serializeBackup(data));
    delete missing.trades;
    expect(parseBackup(JSON.stringify(missing))).toEqual({ ok: false, error: 'The backup is missing its trades list.' });
    const bad = JSON.parse(serializeBackup(data));
    bad.trades[0].shares = -1;
    expect(parseBackup(JSON.stringify(bad))).toEqual({ ok: false, error: 'Item 1 in trades is not valid.' });
  });

  const mutate = (fn: (b: any) => void): string => {
    const b = JSON.parse(serializeBackup(data));
    fn(b);
    return JSON.stringify(b);
  };
  const SETTINGS = { ok: false, error: 'The backup’s settings are not valid.' };

  it('rejects invalid TFSA limit entries', () => {
    expect(parseBackup(mutate((b) => { b.settings.tfsaAnnualLimits.abc = 7000; }))).toEqual(SETTINGS);
    expect(parseBackup(mutate((b) => { b.settings.tfsaAnnualLimits['2027'] = -1; }))).toEqual(SETTINGS);
    expect(parseBackup(mutate((b) => { b.settings.tfsaAnnualLimits['2027'] = '7000'; }))).toEqual(SETTINGS);
    expect(parseBackup(mutate((b) => { b.settings.tfsaAnnualLimits['2027'] = null; }))).toEqual(SETTINGS);
  });

  it('rejects invalid optional settings', () => {
    expect(parseBackup(mutate((b) => { b.settings.lastBackupAt = 5; }))).toEqual(SETTINGS);
    expect(parseBackup(mutate((b) => { b.settings.lastBackupAt = 'not a date'; }))).toEqual(SETTINGS);
    expect(parseBackup(mutate((b) => { b.settings.lastAccountId = 1; }))).toEqual(SETTINGS);
    const ok = parseBackup(mutate((b) => {
      b.settings.lastBackupAt = '2026-12-01T00:00:00.000Z';
      b.settings.lastAccountId = 'a1';
    }));
    expect(ok.ok).toBe(true);
  });

  it('rejects malformed baselines', () => {
    const bad = { ok: false, error: 'Item 1 in room baselines is not valid.' };
    expect(parseBackup(mutate((b) => { b.baselines[0].asOf = '2026-1-1'; }))).toEqual(bad);
    expect(parseBackup(mutate((b) => { b.baselines[0].fhsaLifetimeContributed = -5; }))).toEqual(bad);
    expect(parseBackup(mutate((b) => { b.baselines[0].fhsaLifetimeContributed = 'x'; }))).toEqual(bad);
    expect(parseBackup(mutate((b) => { b.baselines[0].fhsaLifetimeContributed = 100; })).ok).toBe(true);
  });

  it('rejects malformed dates, notes and prices', () => {
    expect(parseBackup(mutate((b) => { b.cashFlows[0].date = '2026-02-01T00:00'; })))
      .toEqual({ ok: false, error: 'Item 1 in cash flows is not valid.' });
    expect(parseBackup(mutate((b) => { b.cashFlows[0].note = 7; })))
      .toEqual({ ok: false, error: 'Item 1 in cash flows is not valid.' });
    expect(parseBackup(mutate((b) => { b.trades[0].executedAt = '2026-01-05'; })))
      .toEqual({ ok: false, error: 'Item 1 in trades is not valid.' });
    expect(parseBackup(mutate((b) => { b.trades[0].executedAt = '2026-01-05T10:00Z'; })))
      .toEqual({ ok: false, error: 'Item 1 in trades is not valid.' });
    expect(parseBackup(mutate((b) => { b.trades[0].note = {}; })))
      .toEqual({ ok: false, error: 'Item 1 in trades is not valid.' });
    expect(parseBackup(mutate((b) => { b.prices[0].price = -1; })))
      .toEqual({ ok: false, error: 'Item 1 in prices is not valid.' });
    expect(parseBackup(mutate((b) => { b.trades[0].note = 'ok'; b.cashFlows[0].note = 'ok'; })).ok).toBe(true);
  });

  it('rejects duplicate ids, tickers and baseline types', () => {
    expect(parseBackup(mutate((b) => { b.accounts.push({ ...b.accounts[0], name: 'Copy' }); })))
      .toEqual({ ok: false, error: 'The backup has duplicate accounts.' });
    expect(parseBackup(mutate((b) => { b.trades.push({ ...b.trades[0] }); })))
      .toEqual({ ok: false, error: 'The backup has duplicate trades.' });
    expect(parseBackup(mutate((b) => { b.cashFlows.push({ ...b.cashFlows[0] }); })))
      .toEqual({ ok: false, error: 'The backup has duplicate cash flows.' });
    expect(parseBackup(mutate((b) => { b.prices.push({ ...b.prices[0], currency: 'USD' }); })))
      .toEqual({ ok: false, error: 'The backup has duplicate prices.' });
    expect(parseBackup(mutate((b) => { b.baselines.push({ ...b.baselines[0], roomCad: 1 }); })))
      .toEqual({ ok: false, error: 'The backup has duplicate room baselines.' });
  });

  it('rejects activity that points at a missing account', () => {
    const orphan = JSON.parse(serializeBackup(data));
    orphan.trades[0].accountId = 'ghost';
    expect(parseBackup(JSON.stringify(orphan))).toEqual({
      ok: false, error: 'Some activity refers to an account that isn’t in the backup.',
    });
  });

  it('keeps broker links on accounts and rejects invalid or shared ones', () => {
    const file = JSON.parse(serializeBackup(data));
    file.accounts[0].brokerRef = 'ws:TEST0001CAD';
    const ok = parseBackup(JSON.stringify(file));
    expect(ok.ok && ok.data.accounts[0].brokerRef).toBe('ws:TEST0001CAD');
    file.accounts[0].brokerRef = 7;
    expect(parseBackup(JSON.stringify(file))).toEqual({ ok: false, error: 'Item 1 in accounts is not valid.' });
    file.accounts[0].brokerRef = 'ws:TEST0001CAD';
    file.accounts.push({ ...file.accounts[0], id: 'a2' });
    expect(parseBackup(JSON.stringify(file))).toEqual({ ok: false, error: 'The backup has duplicate broker links.' });
  });

  it('keeps repeating deposits and validates them', () => {
    const rule = { id: 'r1', accountId: 'a1', amountCad: 131.31, everyWeeks: 2, nextDate: '2027-01-01' };
    const withRules = (rules: unknown) => {
      const file = JSON.parse(serializeBackup(data));
      file.settings.recurringDeposits = rules;
      return parseBackup(JSON.stringify(file));
    };
    const ok = withRules([rule, { ...rule, id: 'r2', note: 'Payroll' }]);
    expect(ok.ok && ok.data.settings.recurringDeposits).toEqual([rule, { ...rule, id: 'r2', note: 'Payroll' }]);
    // Older backups have none, which is fine.
    expect(parseBackup(serializeBackup(data)).ok).toBe(true);

    const invalid = { ok: false, error: 'Item 1 in repeating deposits is not valid.' };
    expect(withRules([{ ...rule, amountCad: 0 }])).toEqual(invalid);
    expect(withRules([{ ...rule, everyWeeks: 3 }])).toEqual(invalid);
    expect(withRules([{ ...rule, nextDate: '2027-1-1' }])).toEqual(invalid);
    expect(withRules([{ ...rule, note: 5 }])).toEqual(invalid);
    expect(withRules({})).toEqual({ ok: false, error: 'The backup is missing its repeating deposits list.' });
    expect(withRules([rule, rule])).toEqual({ ok: false, error: 'The backup has duplicate repeating deposits.' });
    expect(withRules([{ ...rule, accountId: 'nope' }]))
      .toEqual({ ok: false, error: 'A repeating deposit refers to an account that isn’t in the backup.' });
  });

  it('reminds after 30 days or when never backed up', () => {
    const now = new Date('2026-12-08T00:00:00Z');
    expect(needsBackup(undefined, now)).toBe(true);
    expect(needsBackup('2026-11-20T00:00:00Z', now)).toBe(false);
    expect(needsBackup('2026-11-01T00:00:00Z', now)).toBe(true);
  });
});
