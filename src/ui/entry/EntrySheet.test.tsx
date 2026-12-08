import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/db';
import { addAccount, saveTrade } from '../../db/repo';
import { makeTrade } from '../../test/fixtures';
import { resetDb } from '../../test/helpers';
import { ToastProvider } from '../components/Toast';
import { useAppData } from '../useAppData';
import { EntrySheet } from './EntrySheet';
import type { EntryTarget } from './types';

function Harness({ target, onClose }: { target: EntryTarget; onClose: () => void }) {
  const data = useAppData();
  return data.loaded ? <ToastProvider><EntrySheet target={target} data={data} onClose={onClose} /></ToastProvider> : null;
}

beforeEach(resetDb);

describe('EntrySheet', () => {
  it('saves a buy and seeds the ticker price', async () => {
    const account = await addAccount('Wealthsimple TFSA', 'TFSA');
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={onClose} />);
    await user.type(await screen.findByLabelText('Ticker'), 'vfv.to');
    await user.type(screen.getByLabelText('Shares'), '10');
    await user.type(screen.getByLabelText('Price'), '100');
    expect(screen.getByText('Total cost: $1,000.00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save Trade' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [trade] = await db.trades.toArray();
    expect(trade).toMatchObject({ accountId: account.id, side: 'BUY', ticker: 'VFV.TO', shares: 10, price: 100, fee: 0 });
    expect((await db.prices.get('VFV.TO'))?.price).toBe(100);
  });

  it('blocks an oversell with an inline error', async () => {
    await addAccount('TFSA', 'TFSA');
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={vi.fn()} />);
    await user.click(await screen.findByRole('radio', { name: 'Sell' }));
    await user.type(screen.getByLabelText('Ticker'), 'AAPL');
    await user.type(screen.getByLabelText('Shares'), '5');
    await user.type(screen.getByLabelText('Price'), '10');
    await user.click(screen.getByRole('button', { name: 'Save Trade' }));
    expect(await screen.findByText('You held 0 shares of AAPL at that time.')).toBeInTheDocument();
    expect(await db.trades.count()).toBe(0);
  });

  it('picks the currency of a known ticker', async () => {
    const account = await addAccount('RRSP', 'RRSP');
    await saveTrade(makeTrade({ accountId: account.id, ticker: 'AAPL', currency: 'USD' }));
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={vi.fn()} />);
    await user.type(await screen.findByLabelText('Ticker'), 'aapl');
    expect(screen.getByLabelText('Currency')).toHaveValue('USD');
  });

  it('saves a deposit', async () => {
    await addAccount('TFSA', 'TFSA');
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={onClose} />);
    await user.click(await screen.findByRole('radio', { name: 'Cash' }));
    await user.type(screen.getByLabelText('Amount (CAD)'), '500');
    await user.click(screen.getByRole('button', { name: 'Save Deposit' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [flow] = await db.cashFlows.toArray();
    expect(flow).toMatchObject({ kind: 'DEPOSIT', amountCad: 500 });
  });

  it('deletes a trade with Undo', async () => {
    const account = await addAccount('TFSA', 'TFSA');
    const trade = makeTrade({ accountId: account.id });
    await saveTrade(trade);
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'trade', trade }} onClose={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Delete Trade' }));
    await waitFor(async () => expect(await db.trades.count()).toBe(0));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await db.trades.count()).toBe(1));
  });

  it('asks before switching Trade to Cash with unsaved changes', async () => {
    await addAccount('TFSA', 'TFSA');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={vi.fn()} />);
    await user.type(await screen.findByLabelText('Ticker'), 'VFV.TO');
    await user.click(screen.getByRole('radio', { name: 'Cash' }));
    expect(confirm).toHaveBeenCalledWith('Discard your changes?');
    expect(screen.getByRole('radio', { name: 'Trade' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Ticker')).toHaveValue('VFV.TO');

    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('radio', { name: 'Cash' }));
    expect(screen.getByLabelText('Amount (CAD)')).toBeInTheDocument();
    confirm.mockRestore();
  });

  it('switches without asking when nothing changed', async () => {
    await addAccount('TFSA', 'TFSA');
    const confirm = vi.spyOn(window, 'confirm');
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={vi.fn()} />);
    await user.click(await screen.findByRole('radio', { name: 'Cash' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Amount (CAD)')).toBeInTheDocument();
    confirm.mockRestore();
  });
});
