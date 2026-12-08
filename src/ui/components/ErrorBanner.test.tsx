import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/db';
import { addAccount, saveTrade } from '../../db/repo';
import { makeTrade } from '../../test/fixtures';
import { goToTab, renderApp, resetDb } from '../../test/helpers';
import { reportError, safeWrite } from './ErrorBanner';

beforeEach(async () => {
  await resetDb();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('error banner', () => {
  it('shows a persistent banner when saving a trade fails, and lets you try again', async () => {
    await addAccount('TFSA', 'TFSA');
    const put = vi.spyOn(db.trades, 'put').mockRejectedValueOnce(new Error('The disk is full'));
    const user = await renderApp();
    await goToTab(user, 'Activity');
    await user.click(screen.getByRole('button', { name: 'Add Activity' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Activity' });
    await user.type(within(dialog).getByLabelText('Ticker'), 'VFV.TO');
    await user.type(within(dialog).getByLabelText('Shares'), '1');
    await user.type(within(dialog).getByLabelText('Price'), '10');
    await user.click(within(dialog).getByRole('button', { name: 'Save Trade' }));

    const alert = await screen.findByText(/Couldn’t save\./);
    expect(alert.closest('[role="alert"]')).toHaveTextContent('Couldn’t save. The disk is full. Close and reopen Folio and try again.');
    // The sheet stays open with Save re-enabled.
    expect(within(dialog).getByRole('button', { name: 'Save Trade' })).toBeEnabled();
    expect(put).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole('button', { name: 'Save Trade' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await db.trades.count()).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/Couldn’t save\./)).not.toBeInTheDocument();
  });

  it('surfaces a failed Undo restore', async () => {
    const a = await addAccount('TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id, executedAt: '2026-11-20T10:00' }));
    const user = await renderApp();
    await goToTab(user, 'Activity');
    await user.click(await screen.findByText('Buy VFV.TO'));
    await user.click(await screen.findByRole('button', { name: 'Delete Trade' }));
    await waitFor(async () => expect(await db.trades.count()).toBe(0));

    vi.spyOn(db.trades, 'put').mockRejectedValueOnce(new Error('Storage was cleared'));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText(/Storage was cleared\./)).toBeInTheDocument();
  });

  it('shows errors reported outside React, like unhandled rejections', async () => {
    await renderApp();
    act(() => reportError(new Error('Something broke')));
    expect(await screen.findByText(/Something broke\./)).toBeInTheDocument();
  });

  it('reopens a closed database once and retries the write', async () => {
    db.close();
    const ok = await safeWrite(() => db.accounts.add({ id: 'a1', name: 'TFSA', type: 'TFSA', createdAt: '2026-01-01' }));
    expect(ok).toBe(true);
    expect(await db.accounts.count()).toBe(1);
  });

  it('reports a write that keeps failing', async () => {
    const report = vi.fn();
    const ok = await safeWrite(() => Promise.reject(new Error('nope')), report);
    expect(ok).toBe(false);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ message: 'nope' }));
  });
});
