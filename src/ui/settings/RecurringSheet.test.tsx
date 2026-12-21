import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/db';
import { addAccount, getSettings, saveCashFlow, updateSettings } from '../../db/repo';
import { formatDate, todayIso } from '../../domain/dates';
import { addDays } from '../../domain/recurring';
import { makeFlow } from '../../test/fixtures';
import { activeScreen, goToTab, renderApp, resetDb } from '../../test/helpers';

beforeEach(resetDb);

describe('Repeating deposits', () => {
  it('adds a rule in Settings; past-due deposits appear in Activity with a toast', async () => {
    await addAccount('Canada Life RRSP', 'RRSP');
    const today = todayIso();
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(screen.getByRole('button', { name: 'Add Repeating Deposit' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Repeating Deposit' });
    expect(within(dialog).getByLabelText('Every')).toHaveValue('2');

    // Validation first.
    await user.click(within(dialog).getByRole('button', { name: 'Save Repeating Deposit' }));
    expect(within(dialog).getByText('Enter an amount greater than 0.')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Amount (CAD)'), '131.31');
    const next = within(dialog).getByLabelText('Next deposit');
    await user.clear(next);
    await user.type(next, addDays(today, -21));
    await user.click(within(dialog).getByRole('button', { name: 'Save Repeating Deposit' }));

    expect(await screen.findByText('Added 2 repeating deposits')).toBeInTheDocument();
    const rule = (await getSettings()).recurringDeposits?.[0];
    expect(rule).toMatchObject({ amountCad: 131.31, everyWeeks: 2, nextDate: addDays(today, 7) });
    expect(await activeScreen().findByText(`$131.31 every 2 weeks, next ${formatDate(addDays(today, 7))}`)).toBeInTheDocument();

    await goToTab(user, 'Activity');
    expect(activeScreen().getAllByText('Deposit')).toHaveLength(2);
    expect((await db.cashFlows.toArray()).map((f) => f.date).sort()).toEqual([addDays(today, -21), addDays(today, -7)]);
  });

  it('adds deposits that came due while the app was closed when it opens', async () => {
    const a = await addAccount('Canada Life DPSP', 'DPSP');
    await updateSettings({
      recurringDeposits: [{ id: 'r1', accountId: a.id, amountCad: 131.31, everyWeeks: 2, nextDate: todayIso() }],
    });
    await renderApp();
    expect(await screen.findByText('Added 1 repeating deposit')).toBeInTheDocument();
    expect(await db.cashFlows.count()).toBe(1);
  });

  it('edits and deletes a rule with Undo; added deposits stay', async () => {
    const a = await addAccount('Canada Life RRSP', 'RRSP');
    await saveCashFlow(makeFlow({ accountId: a.id }));
    await updateSettings({
      recurringDeposits: [{ id: 'r1', accountId: a.id, amountCad: 131.31, everyWeeks: 2, nextDate: '2099-01-02' }],
    });
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(await activeScreen().findByText('$131.31 every 2 weeks, next Jan 2, 2099'));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Repeating Deposit' });
    await user.selectOptions(within(dialog).getByLabelText('Every'), '4');
    await user.click(within(dialog).getByRole('button', { name: 'Save Repeating Deposit' }));
    expect(await activeScreen().findByText('$131.31 every 4 weeks, next Jan 2, 2099')).toBeInTheDocument();

    await user.click(activeScreen().getByText('$131.31 every 4 weeks, next Jan 2, 2099'));
    const again = await screen.findByRole('dialog', { name: 'Edit Repeating Deposit' });
    await user.click(within(again).getByRole('button', { name: 'Delete Repeating Deposit' }));
    await waitFor(async () => expect((await getSettings()).recurringDeposits).toEqual([]));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await getSettings()).recurringDeposits).toHaveLength(1));
    expect(await db.cashFlows.count()).toBe(1);
  });
});
