import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/db';
import { addAccount, saveCashFlow } from '../../db/repo';
import { qtXlsx, wsCsv } from '../../test/brokerFixtures';
import { activeScreen, goToTab, renderApp, resetDb } from '../../test/helpers';

beforeEach(resetDb);

const csv = wsCsv([
  { date: '2026-03-01', activity: 'MoneyMovement', sub: 'EFT', description: 'Deposit', net: '500' },
  { date: '2026-03-02', activity: 'MoneyMovement', sub: 'EFT', description: 'Deposit', net: '250' },
  { date: '2026-03-03', activity: 'Trade', sub: 'BUY', symbol: 'ZZZQ', currency: 'USD', quantity: '2', price: '10', commission: '0',
    description: 'ZZZQ - Test Co: Bought 2 shares, FX Rate: 1.4' },
  { date: '2026-03-04', activity: 'Interest', description: 'Interest', net: '0.12' },
  { date: '2026-03-05', activity: 'Trade', sub: 'SELL', symbol: 'NOPE', currency: 'USD', quantity: '-1', price: '5', commission: '0',
    description: 'NOPE: Sold 1 share, FX Rate: 1.4' },
]);

const pick = (bytes: string | Uint8Array, name: string) => {
  const input = screen.getByLabelText('Broker activity file');
  fireEvent.change(input, { target: { files: [new File([bytes as BlobPart], name)] } });
};

describe('Import from broker', () => {
  it('reviews, maps the account, adds only new items, and maps automatically next time', async () => {
    const tfsa = await addAccount('Wealthsimple TFSA', 'TFSA');
    // Already in Folio from an earlier import, under a different id.
    await saveCashFlow({ id: 'cf0001', accountId: tfsa.id, kind: 'DEPOSIT', amountCad: 500, date: '2026-03-01', note: 'Deposit' });
    const user = await renderApp();
    await goToTab(user, 'Settings');

    pick(csv, 'activities-export.csv');
    const dialog = await screen.findByRole('dialog', { name: 'Import from Wealthsimple' });
    expect(within(dialog).getByLabelText('Wealthsimple TFSA ending …01')).toHaveValue(tfsa.id);
    const summary = within(dialog).getByRole('list', { name: 'Import summary' });
    expect(summary).toHaveTextContent('2 new: 1 deposit, 1 trade');
    expect(summary).toHaveTextContent('1 already in Folio');
    expect(summary).toHaveTextContent('1 not tracked (interest)');
    expect(summary).toHaveTextContent('1 sale skipped: no matching buy');
    await user.click(within(dialog).getByRole('button', { name: 'Add 2 Items' }));

    expect(await screen.findByText('Added 2 items from Wealthsimple')).toBeInTheDocument();
    await waitFor(async () => expect(await db.trades.count()).toBe(1));
    expect(await db.cashFlows.count()).toBe(2);
    expect((await db.accounts.get(tfsa.id))?.brokerRef).toBe('ws:TESTTFSA01CAD');
    expect((await db.prices.get('ZZZQ'))?.price).toBe(10);

    // Same file again: linked automatically, nothing new.
    pick(csv, 'activities-export.csv');
    const again = await screen.findByRole('dialog', { name: 'Import from Wealthsimple' });
    expect(within(again).queryByLabelText('Wealthsimple TFSA ending …01')).not.toBeInTheDocument();
    expect(within(again).getByRole('button', { name: 'Nothing new to add' })).toBeDisabled();
    await user.click(within(again).getByRole('button', { name: 'Cancel' }));

    await goToTab(user, 'Activity');
    expect(activeScreen().getAllByText('Deposit')).toHaveLength(2);
  });

  it('creates a new account for an unmatched broker account', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    pick(qtXlsx([{ date: '2026-02-03', action: 'CON', description: 'CONT 1', net: '1000.00', activity: 'Deposits' }]), 'Activities.xlsx');
    const dialog = await screen.findByRole('dialog', { name: 'Import from Questrade' });
    expect(within(dialog).getByLabelText('Questrade Individual TFSA ending …01')).toHaveValue('NEW');
    await user.click(within(dialog).getByRole('button', { name: 'Add 1 Item' }));
    expect(await screen.findByText('Added 1 item from Questrade')).toBeInTheDocument();
    const [account] = await db.accounts.toArray();
    expect(account).toMatchObject({ name: 'Questrade TFSA', type: 'TFSA', brokerRef: 'qt:99990001' });
  });

  it('explains files it cannot read', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    pick('hello,world\n1,2\n', 'notes.csv');
    expect(await screen.findByRole('alert')).toHaveTextContent('Folio can’t read this file.');
  });
});
