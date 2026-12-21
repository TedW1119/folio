import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/db';
import { getSettings } from '../../db/repo';
import { serializeBackup } from '../../domain/backup';
import { TFSA_ANNUAL_LIMITS } from '../../domain/tfsaLimits';
import { activeScreen, goToTab, renderApp, resetDb } from '../../test/helpers';

beforeEach(resetDb);

describe('SettingsScreen', () => {
  it('adds an account', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(screen.getByRole('button', { name: 'Add Account' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Account' });
    await user.type(within(dialog).getByLabelText('Name'), 'Wealthsimple RRSP');
    await user.selectOptions(within(dialog).getByLabelText('Type'), 'RRSP');
    await user.click(within(dialog).getByRole('button', { name: 'Add Account' }));
    expect(await activeScreen().findByText('Wealthsimple RRSP')).toBeInTheDocument();
    expect((await db.accounts.toArray())[0].type).toBe('RRSP');
  });

  it('saves the exchange rate on blur', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    const input = screen.getByLabelText('USD → CAD');
    await user.clear(input);
    await user.type(input, '1.5');
    await user.tab();
    await waitFor(async () => expect((await getSettings()).usdCadRate).toBe(1.5));
  });

  it('saves the exchange rate once on Enter followed by blur', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    const put = vi.spyOn(db.meta, 'put');
    const input = screen.getByLabelText('USD → CAD');
    await user.clear(input);
    await user.type(input, '1.45{Enter}');
    await user.tab();
    await waitFor(async () => expect((await getSettings()).usdCadRate).toBe(1.45));
    expect(put.mock.calls.filter(([row]) => row.key === 'settings')).toHaveLength(1);
    expect(screen.getAllByText('Exchange rate updated')).toHaveLength(1);
    put.mockRestore();
  });

  it('guards the account sheet against a double submit', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(screen.getByRole('button', { name: 'Add Account' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Account' });
    await user.type(within(dialog).getByLabelText('Name'), 'Questrade TFSA');
    const form = within(dialog).getByRole('button', { name: 'Add Account' }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await db.accounts.count()).toBe(1);
  });

  it('offers a Share Backup button when iOS rejects the share sheet after async work', async () => {
    const share = vi.fn()
      .mockRejectedValueOnce(new DOMException('Must be handling a user gesture', 'NotAllowedError'))
      .mockResolvedValueOnce(undefined);
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    try {
      const user = await renderApp();
      await goToTab(user, 'Settings');
      await user.click(screen.getByRole('button', { name: 'Export Backup' }));
      await user.click(await screen.findByRole('button', { name: 'Share Backup' }));
      expect(share).toHaveBeenCalledTimes(2);
      expect(share.mock.calls[1][0].files[0]).toBeInstanceOf(File);
      expect(await screen.findByText('Backup exported')).toBeInTheDocument();
      expect((await getSettings()).lastBackupAt).toBeDefined();
    } finally {
      delete (navigator as { canShare?: unknown }).canShare;
      delete (navigator as { share?: unknown }).share;
    }
  });

  it('sets a TFSA baseline', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(screen.getByRole('button', { name: /^TFSA Not set/ }));
    const dialog = await screen.findByRole('dialog', { name: 'TFSA Room' });
    await user.click(within(dialog).getByRole('radio', { name: 'Enter room' }));
    await user.type(within(dialog).getByLabelText('Room (CAD)'), '7000');
    await user.click(within(dialog).getByRole('button', { name: 'Save Room' }));
    await waitFor(async () => expect((await db.baselines.get('TFSA'))?.roomCad).toBe(7000));
  });

  it('works out TFSA room from the year you turned 18', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(screen.getByRole('button', { name: /^TFSA Not set/ }));
    const dialog = await screen.findByRole('dialog', { name: 'TFSA Room' });
    expect(within(dialog).getByRole('radio', { name: 'Full history' })).toHaveAttribute('aria-checked', 'true');
    await user.type(within(dialog).getByLabelText('Year You Turned 18'), '2020');
    await user.click(within(dialog).getByRole('button', { name: 'Save Room' }));
    await waitFor(async () => expect(await db.baselines.get('TFSA')).toEqual({ type: 'TFSA', roomCad: 6000, asOf: '2020-01-01' }));
  });

  it('rejects a year in the future for full-history TFSA room', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(screen.getByRole('button', { name: /^TFSA Not set/ }));
    const dialog = await screen.findByRole('dialog', { name: 'TFSA Room' });
    await user.type(within(dialog).getByLabelText('Year You Turned 18'), '2999');
    await user.click(within(dialog).getByRole('button', { name: 'Save Room' }));
    expect(await within(dialog).findByText('Enter a year from 1900 to this year.')).toBeInTheDocument();
    expect(await db.baselines.get('TFSA')).toBeUndefined();
  });

  it('starts FHSA room on the date it was opened', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(screen.getByRole('button', { name: /^FHSA Not set/ }));
    const dialog = await screen.findByRole('dialog', { name: 'FHSA Room' });
    const opened = within(dialog).getByLabelText('Date Opened');
    await user.clear(opened);
    await user.type(opened, '2024-04-10');
    await user.click(within(dialog).getByRole('button', { name: 'Save Room' }));
    await waitFor(async () => expect(await db.baselines.get('FHSA')).toEqual({ type: 'FHSA', roomCad: 8000, asOf: '2024-04-10', fhsaLifetimeContributed: 0 }));
  });

  it('rejects an invalid backup and restores a valid one', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    const input = screen.getByLabelText('Backup file');
    fireEvent.change(input, { target: { files: [new File(['nope'], 'b.json', { type: 'application/json' })] } });
    expect(await screen.findByText('This file isn’t valid JSON. Choose a Folio backup file.')).toBeInTheDocument();

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const backup = serializeBackup({
      accounts: [{ id: 'a1', name: 'Restored TFSA', type: 'TFSA', createdAt: '2026-01-01T00:00:00.000Z' }],
      trades: [], cashFlows: [], prices: [], baselines: [],
      settings: { usdCadRate: 1.35, tfsaAnnualLimits: TFSA_ANNUAL_LIMITS },
    });
    fireEvent.change(input, { target: { files: [new File([backup], 'b.json', { type: 'application/json' })] } });
    expect(await activeScreen().findByText('Restored TFSA')).toBeInTheDocument();
    expect(confirm).toHaveBeenCalled();

    // The data from before the import can be put back.
    await user.click(await screen.findByRole('button', { name: /^Restore Previous Data/ }));
    await waitFor(() => expect(activeScreen().queryByText('Restored TFSA')).not.toBeInTheDocument());
    expect(await db.accounts.count()).toBe(0);
    expect(screen.queryByRole('button', { name: /^Restore Previous Data/ })).not.toBeInTheDocument();
    confirm.mockRestore();
  });
});
