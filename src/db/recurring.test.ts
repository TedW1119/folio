import { beforeEach, describe, expect, it } from 'vitest';
import type { RecurringDeposit } from '../domain/recurring';
import { db } from './db';
import {
  AccountHasActivityError, addAccount, applyRecurringDeposits, deleteAccount, deleteCashFlow, deleteRecurringDeposit,
  getSettings, saveRecurringDeposit,
} from './repo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const rule = (accountId: string, p: Partial<RecurringDeposit> = {}): RecurringDeposit =>
  ({ id: 'r1', accountId, amountCad: 131.31, everyWeeks: 2, nextDate: '2026-12-04', ...p });

describe('repeating deposits (repo)', () => {
  it('adds due deposits once and advances the next date', async () => {
    const a = await addAccount('Canada Life RRSP', 'RRSP');
    await saveRecurringDeposit(rule(a.id));
    expect(await applyRecurringDeposits('2026-12-21')).toBe(2);
    const flows = await db.cashFlows.orderBy('date').toArray();
    expect(flows.map((f) => [f.id, f.date, f.amountCad, f.kind])).toEqual([
      ['r1:2026-12-04', '2026-12-04', 131.31, 'DEPOSIT'],
      ['r1:2026-12-18', '2026-12-18', 131.31, 'DEPOSIT'],
    ]);
    expect((await getSettings()).recurringDeposits?.[0].nextDate).toBe('2027-01-01');

    // Running again (e.g. StrictMode double effects) adds nothing.
    expect(await applyRecurringDeposits('2026-12-21')).toBe(0);
    expect(await db.cashFlows.count()).toBe(2);
  });

  it('is safe to run concurrently', async () => {
    const a = await addAccount('Canada Life RRSP', 'RRSP');
    await saveRecurringDeposit(rule(a.id));
    const counts = await Promise.all([applyRecurringDeposits('2026-12-21'), applyRecurringDeposits('2026-12-21')]);
    expect(counts.reduce((x, y) => x + y)).toBe(2);
    expect(await db.cashFlows.count()).toBe(2);
  });

  it('does not re-add a generated deposit the user deleted', async () => {
    const a = await addAccount('Canada Life RRSP', 'RRSP');
    await saveRecurringDeposit(rule(a.id));
    await applyRecurringDeposits('2026-12-21');
    await deleteCashFlow('r1:2026-12-04');
    expect(await applyRecurringDeposits('2026-12-21')).toBe(0);
    expect(await applyRecurringDeposits('2027-01-01')).toBe(1);
    expect((await db.cashFlows.toArray()).map((f) => f.date).sort()).toEqual(['2026-12-18', '2027-01-01']);
  });

  it('applies each rule to its own account', async () => {
    const rrsp = await addAccount('Canada Life RRSP', 'RRSP');
    const dpsp = await addAccount('Canada Life DPSP', 'DPSP');
    await saveRecurringDeposit(rule(rrsp.id));
    await saveRecurringDeposit(rule(dpsp.id, { id: 'r2' }));
    expect(await applyRecurringDeposits('2026-12-04')).toBe(2);
    expect((await db.cashFlows.toArray()).map((f) => f.accountId).sort()).toEqual([rrsp.id, dpsp.id].sort());
  });

  it('leaves rules for a missing account alone', async () => {
    await saveRecurringDeposit(rule('gone'));
    expect(await applyRecurringDeposits('2026-12-21')).toBe(0);
    expect(await db.cashFlows.count()).toBe(0);
    expect((await getSettings()).recurringDeposits?.[0].nextDate).toBe('2026-12-04');
  });

  it('edits and deletes rules; deleting keeps already-added deposits', async () => {
    const a = await addAccount('Canada Life RRSP', 'RRSP');
    await saveRecurringDeposit(rule(a.id));
    await saveRecurringDeposit(rule(a.id, { amountCad: 150 }));
    expect((await getSettings()).recurringDeposits).toEqual([rule(a.id, { amountCad: 150 })]);
    await applyRecurringDeposits('2026-12-04');
    await deleteRecurringDeposit('r1');
    expect((await getSettings()).recurringDeposits).toEqual([]);
    expect(await db.cashFlows.count()).toBe(1);
  });

  it('blocks deleting an account that a repeating deposit uses', async () => {
    const a = await addAccount('Canada Life DPSP', 'DPSP');
    await saveRecurringDeposit(rule(a.id, { nextDate: '2099-01-01' }));
    await expect(deleteAccount(a.id)).rejects.toBeInstanceOf(AccountHasActivityError);
    await deleteRecurringDeposit('r1');
    await deleteAccount(a.id);
    expect(await db.accounts.count()).toBe(0);
  });
});
