import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/db';
import { addAccount, saveBaseline, saveCashFlow } from '../../db/repo';
import { makeFlow } from '../../test/fixtures';
import { goToTab, renderApp, resetDb } from '../../test/helpers';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 8, 12, 0));
  await resetDb();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('RoomScreen', () => {
  it('prompts to set up room when no baseline exists', async () => {
    const user = await renderApp();
    await goToTab(user, 'Room');
    expect(screen.getByRole('button', { name: 'Set Up TFSA Room' })).toBeInTheDocument();
  });

  it('opens the room sheet from the Room screen', async () => {
    const user = await renderApp();
    await goToTab(user, 'Room');
    await user.click(screen.getByRole('button', { name: 'Set Up TFSA Room' }));
    const dialog = await screen.findByRole('dialog', { name: 'TFSA Room' });
    await user.type(within(dialog).getByLabelText('Year You Turned 18'), '2026');
    await user.click(within(dialog).getByRole('button', { name: 'Save Room' }));
    await waitFor(async () => expect((await db.baselines.get('TFSA'))?.roomCad).toBe(7000));
    expect(screen.getByRole('heading', { name: 'Room', level: 1 })).toBeInTheDocument();
  });

  it('hides FHSA and RRSP until there is an account or a baseline for them', async () => {
    const user = await renderApp();
    await goToTab(user, 'Room');
    expect(screen.getByRole('heading', { name: 'TFSA' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Non-registered' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'FHSA' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'RRSP' })).not.toBeInTheDocument();

    await addAccount('FHSA', 'FHSA');
    expect(await screen.findByRole('button', { name: 'Set Up FHSA Room' })).toBeInTheDocument();
    await saveBaseline({ type: 'RRSP', roomCad: 5000, asOf: '2026-01-01' });
    expect(await screen.findByRole('heading', { name: 'RRSP' })).toBeInTheDocument();
  });

  it('shows remaining TFSA room and an over-contribution warning', async () => {
    const a = await addAccount('TFSA', 'TFSA');
    await saveBaseline({ type: 'TFSA', roomCad: 10000, asOf: '2026-01-01' });
    await saveCashFlow(makeFlow({ accountId: a.id, amountCad: 3000, date: '2026-03-01' }));
    const user = await renderApp();
    await goToTab(user, 'Room');
    expect(await screen.findByText('$7,000.00')).toBeInTheDocument();

    await saveCashFlow(makeFlow({ accountId: a.id, amountCad: 9000, date: '2026-04-01' }));
    expect(await screen.findByText('Over-contributed by $2,000.00')).toBeInTheDocument();
  });

  it('refreshes today when the app returns to the foreground', async () => {
    const user = await renderApp();
    await goToTab(user, 'Room');
    expect(screen.getByText(/As of Dec 8, 2026\./)).toBeInTheDocument();
    vi.setSystemTime(new Date(2027, 0, 2, 9, 0));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(await screen.findByText(/As of Jan 2, 2027\./)).toBeInTheDocument();
  });
});

describe('DPSP tile', () => {
  it('shows employer DPSP contributions and says they don’t use RRSP room', async () => {
    const d = await addAccount('Canada Life DPSP', 'DPSP');
    await saveCashFlow(makeFlow({ accountId: d.id, amountCad: 919.17, date: '2025-12-19' }));
    const user = await renderApp();
    await goToTab(user, 'Room');
    expect(await screen.findByRole('heading', { name: 'DPSP' })).toBeInTheDocument();
    expect(screen.getByText('employer contributions, don’t use your RRSP room')).toBeInTheDocument();
  });
});
