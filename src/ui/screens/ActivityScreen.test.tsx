import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { addAccount, saveCashFlow, saveTrade } from '../../db/repo';
import { makeFlow, makeTrade } from '../../test/fixtures';
import { goToTab, renderApp, resetDb } from '../../test/helpers';

beforeEach(resetDb);

describe('ActivityScreen', () => {
  it('shows an empty state without accounts', async () => {
    const user = await renderApp();
    await goToTab(user, 'Activity');
    expect(screen.getByText('No accounts yet')).toBeInTheDocument();
  });

  it('lists activity by month, filters, and opens editors', async () => {
    const a = await addAccount('Questrade TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id, executedAt: '2026-11-20T10:00' }));
    await saveCashFlow(makeFlow({ accountId: a.id, date: '2026-11-01' }));
    const user = await renderApp();
    await goToTab(user, 'Activity');

    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.getByText('Buy VFV.TO')).toBeInTheDocument();
    expect(screen.getByText('Deposit')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Show'), 'TRADES');
    expect(screen.queryByText('Deposit')).not.toBeInTheDocument();

    await user.click(screen.getByText('Buy VFV.TO'));
    expect(await screen.findByRole('dialog', { name: 'Edit Trade' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Add Activity' }));
    expect(await screen.findByRole('dialog', { name: 'New Activity' })).toBeInTheDocument();
  });
});

describe('Stocks view', () => {
  it('shows average buy, average sell and the difference for each stock', async () => {
    const a = await addAccount('Questrade TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id, ticker: 'AMD', currency: 'USD', shares: 5, price: 200, executedAt: '2026-01-05T10:00' }));
    await saveTrade(makeTrade({ accountId: a.id, ticker: 'AMD', currency: 'USD', side: 'SELL', shares: 5, price: 250, executedAt: '2026-04-20T10:00' }));
    await saveTrade(makeTrade({ accountId: a.id, ticker: 'NBIS', currency: 'USD', shares: 2, price: 230, executedAt: '2026-06-01T10:00' }));
    const user = await renderApp();
    await goToTab(user, 'Activity');
    await user.click(screen.getByRole('radio', { name: 'Stocks' }));
    expect(await screen.findByText('Avg buy $200.00')).toBeInTheDocument();
    expect(screen.getByText('Avg sell $250.00')).toBeInTheDocument();
    expect(screen.getByText('+25.00%')).toBeInTheDocument();
    expect(screen.getByText('+$250.00')).toBeInTheDocument();
    expect(screen.getAllByText('USD', { selector: '.ccy' })).toHaveLength(2);
    expect(screen.getByText('Avg buy $230.00')).toBeInTheDocument();
    expect(screen.getByText('Not sold yet')).toBeInTheDocument();
    expect(screen.queryByLabelText('Show')).not.toBeInTheDocument();
  });
});
