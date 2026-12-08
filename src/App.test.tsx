import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addAccount, saveTrade, updateSettings } from './db/repo';
import { makeTrade } from './test/fixtures';
import { goToTab, renderApp, resetDb } from './test/helpers';

beforeEach(resetDb);
afterEach(() => vi.restoreAllMocks());

describe('App shell', () => {
  it('starts on Portfolio and switches tabs', async () => {
    const user = await renderApp();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    await goToTab(user, 'Activity');
    await goToTab(user, 'Room');
    await goToTab(user, 'Settings');
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
  });

  it('keeps each tab’s state and scroll position when switching tabs', async () => {
    const a = await addAccount('TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id, ticker: 'VFV.TO' }));
    await updateSettings({ lastBackupAt: new Date().toISOString() });
    const scrollTo = vi.spyOn(window, 'scrollTo');
    const user = await renderApp();

    await user.click(await screen.findByText('VFV.TO'));
    expect(await screen.findByRole('heading', { name: 'VFV.TO', level: 1 })).toBeInTheDocument();

    await goToTab(user, 'Activity');
    await user.selectOptions(screen.getByLabelText('Show'), 'CASH');
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 340 });
    await goToTab(user, 'Room');
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);

    await goToTab(user, 'Activity');
    expect(scrollTo).toHaveBeenLastCalledWith(0, 340);
    expect(screen.getByLabelText('Show')).toHaveValue('CASH');

    await user.click(screen.getByRole('button', { name: 'Portfolio' }));
    expect(await screen.findByRole('heading', { name: 'VFV.TO', level: 1 })).toBeInTheDocument();
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });
});
