import { beforeEach, describe, expect, it } from 'vitest';
import { makeFlow, makeTrade } from '../test/fixtures';
import { db } from './db';
import {
  addAccount, deleteAccount, exportAll, getPreImport, getSettings, importReplacing, replaceAll, restorePreImport,
  saveCashFlow, saveTrade, setPrice, updateSettings,
} from './repo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('repo', () => {
  it('returns default settings and merges updates', async () => {
    const s = await getSettings();
    expect(s.usdCadRate).toBe(1.38);
    expect(s.tfsaAnnualLimits[2026]).toBe(7000);
    await updateSettings({ usdCadRate: 1.4, tfsaAnnualLimits: { 2027: 7000 } });
    const s2 = await getSettings();
    expect(s2.usdCadRate).toBe(1.4);
    expect(s2.tfsaAnnualLimits[2027]).toBe(7000);
    expect(s2.tfsaAnnualLimits[2009]).toBe(5000);
  });

  it('does not lose either of two concurrent settings updates', async () => {
    await Promise.all([updateSettings({ usdCadRate: 1.5 }), updateSettings({ lastAccountId: 'a1' })]);
    const s = await getSettings();
    expect(s.usdCadRate).toBe(1.5);
    expect(s.lastAccountId).toBe('a1');
  });

  it('blocks deleting an account that has activity', async () => {
    const a = await addAccount('  Questrade TFSA ', 'TFSA');
    expect(a.name).toBe('Questrade TFSA');
    await saveCashFlow(makeFlow({ accountId: a.id }));
    await expect(deleteAccount(a.id)).rejects.toThrow('This account has activity');
    const b = await addAccount('Empty', 'RRSP');
    await deleteAccount(b.id);
    expect(await db.accounts.count()).toBe(1);
  });

  it('exports everything and replaces everything', async () => {
    const a = await addAccount('TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id }));
    await setPrice('VFV.TO', 'CAD', 110, new Date('2026-12-01T00:00:00Z'));
    const snapshot = await exportAll();
    expect(snapshot.trades).toHaveLength(1);
    expect(snapshot.prices[0].updatedAt).toBe('2026-12-01T00:00:00.000Z');

    await replaceAll({ ...snapshot, trades: [], accounts: [] });
    expect(await db.trades.count()).toBe(0);
    expect(await db.accounts.count()).toBe(0);
    expect(await db.prices.count()).toBe(1);
  });

  it('saves the current data before an import and can restore it', async () => {
    const a = await addAccount('Before', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id }));
    await updateSettings({ usdCadRate: 1.42 });
    const imported = { ...(await exportAll()), accounts: [], trades: [], settings: { ...(await getSettings()), usdCadRate: 1.3 } };

    await importReplacing(imported, new Date('2026-12-08T12:00:00Z'));
    expect(await db.accounts.count()).toBe(0);
    expect((await getSettings()).usdCadRate).toBe(1.3);
    expect((await getPreImport())?.savedAt).toBe('2026-12-08T12:00:00.000Z');

    // A later replaceAll keeps the snapshot.
    await replaceAll(imported);
    expect(await getPreImport()).toBeDefined();

    await restorePreImport();
    expect((await db.accounts.toArray()).map((x) => x.name)).toEqual(['Before']);
    expect(await db.trades.count()).toBe(1);
    expect((await getSettings()).usdCadRate).toBe(1.42);
    expect(await getPreImport()).toBeUndefined();
  });
});
