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

  it('rejects activity that points at a missing account', () => {
    const orphan = JSON.parse(serializeBackup(data));
    orphan.trades[0].accountId = 'ghost';
    expect(parseBackup(JSON.stringify(orphan))).toEqual({
      ok: false, error: 'Some activity refers to an account that isn’t in the backup.',
    });
  });

  it('reminds after 30 days or when never backed up', () => {
    const now = new Date('2026-12-08T00:00:00Z');
    expect(needsBackup(undefined, now)).toBe(true);
    expect(needsBackup('2026-11-20T00:00:00Z', now)).toBe(false);
    expect(needsBackup('2026-11-01T00:00:00Z', now)).toBe(true);
  });
});
