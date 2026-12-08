import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
});
