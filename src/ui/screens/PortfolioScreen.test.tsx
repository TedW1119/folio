import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/db';
import { addAccount, saveTrade, setPrice, updateSettings } from '../../db/repo';
import { makeTrade } from '../../test/fixtures';
import { renderApp, resetDb } from '../../test/helpers';

beforeEach(resetDb);

describe('PortfolioScreen', () => {
  it('shows an empty state', async () => {
    await renderApp();
    expect(screen.getByText('No holdings yet')).toBeInTheDocument();
  });

  it('totals holdings in CAD and opens a holding to update its price', async () => {
    const a = await addAccount('Questrade TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id, ticker: 'VFV.TO', shares: 10, price: 100 }));
    await saveTrade(makeTrade({ accountId: a.id, ticker: 'AAPL', currency: 'USD', shares: 2, price: 200 }));
    await setPrice('VFV.TO', 'CAD', 110);
    await setPrice('AAPL', 'USD', 250);
    await updateSettings({ usdCadRate: 1.4, lastBackupAt: new Date().toISOString() });
    const user = await renderApp();

    expect(await screen.findByText('$1,800.00')).toBeInTheDocument();
    expect(screen.getByText('+$240.00 (+15.38%)')).toBeInTheDocument();

    await user.click(screen.getByText('VFV.TO'));
    expect(await screen.findByRole('heading', { name: 'VFV.TO', level: 1 })).toBeInTheDocument();
    const input = screen.getByLabelText('Price (CAD)');
    await user.clear(input);
    await user.type(input, '120');
    await user.click(screen.getByRole('button', { name: 'Update Price' }));
    await waitFor(async () => expect((await db.prices.get('VFV.TO'))?.price).toBe(120));

    await user.click(screen.getByRole('button', { name: 'Back to Portfolio' }));
    expect(await screen.findByRole('heading', { name: 'Portfolio', level: 1 })).toBeInTheDocument();
  });

  it('picks up a price saved elsewhere while the detail is open', async () => {
    const a = await addAccount('TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id, ticker: 'VFV.TO' }));
    await setPrice('VFV.TO', 'CAD', 110, new Date('2026-12-01T00:00:00Z'));
    await updateSettings({ lastBackupAt: new Date().toISOString() });
    const user = await renderApp();
    await user.click(await screen.findByText('VFV.TO'));
    const input = await screen.findByLabelText('Price (CAD)');
    expect(input).toHaveValue('110');
    await setPrice('VFV.TO', 'CAD', 125, new Date('2026-12-02T00:00:00Z'));
    await waitFor(() => expect(input).toHaveValue('125'));
  });

  it('never shows a backup reminder banner', async () => {
    const a = await addAccount('TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id }));
    await renderApp();
    expect(await screen.findByText('VFV.TO')).toBeInTheDocument();
    expect(screen.queryByText(/Back up your data/)).not.toBeInTheDocument();
  });
});

describe('realized gains', () => {
  it('shows each sale’s gain in the holding, and no closed-positions list', async () => {
    const a = await addAccount('Questrade TFSA', 'TFSA');
    await saveTrade(makeTrade({ id: 'b1', accountId: a.id, ticker: 'AMD', currency: 'USD', shares: 10, price: 200, executedAt: '2026-01-05T10:00' }));
    await saveTrade(makeTrade({ id: 's1', accountId: a.id, ticker: 'AMD', currency: 'USD', side: 'SELL', shares: 5, price: 250, executedAt: '2026-04-20T10:00' }));
    await saveTrade(makeTrade({ id: 'b2', accountId: a.id, ticker: 'ROOT', currency: 'USD', shares: 1, price: 80, executedAt: '2026-01-05T10:00' }));
    await saveTrade(makeTrade({ id: 's2', accountId: a.id, ticker: 'ROOT', currency: 'USD', side: 'SELL', shares: 1, price: 84, executedAt: '2026-02-05T10:00' }));
    await updateSettings({ lastBackupAt: new Date().toISOString() });
    const user = await renderApp();
    expect(await screen.findByText('AMD')).toBeInTheDocument();
    expect(screen.queryByText('Closed positions')).not.toBeInTheDocument();
    expect(screen.queryByText('ROOT')).not.toBeInTheDocument();
    await user.click(screen.getByText('AMD'));
    expect(await screen.findByText('bought at US$200.00')).toBeInTheDocument();
    expect(screen.getAllByText('+US$250.00 (+25.00%)').length).toBeGreaterThanOrEqual(2);
  });
});
