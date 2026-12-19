// DEV ONLY: loaded from main.tsx behind import.meta.env.DEV and ?demo, so it never ships in the production bundle.
import { db } from '../db/db';
import { addAccount, saveBaseline, saveCashFlow, saveTrade, setPrice, updateSettings } from '../db/repo';
import { newId } from '../domain/id';
import type { CashFlow, Trade } from '../domain/types';

export const DEMO_SEED_MARKER = 'folio-demo-seed';

export async function seedDemo(): Promise<void> {
  // Clear tables rather than db.delete(), which can stall in headless Chrome.
  await db.transaction('rw', db.tables, () => Promise.all(db.tables.map((t) => t.clear())));
  const year = new Date().getFullYear();
  const d = (m: number, day: number) => `${year}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const tfsa = await addAccount('Questrade TFSA', 'TFSA');
  const rrsp = await addAccount('Wealthsimple RRSP', 'RRSP');
  const cash = await addAccount('Questrade Margin', 'NONREG');

  const trade = (p: Omit<Trade, 'id' | 'fee'> & { fee?: number }) => saveTrade({ id: newId(), fee: 0, ...p });
  await trade({ accountId: tfsa.id, side: 'BUY', ticker: 'VFV.TO', currency: 'CAD', shares: 120, price: 118.4, executedAt: `${d(1, 6)}T10:12` });
  await trade({ accountId: tfsa.id, side: 'BUY', ticker: 'XEQT.TO', currency: 'CAD', shares: 210, price: 31.05, fee: 4.95, executedAt: `${d(2, 3)}T09:41` });
  await trade({ accountId: tfsa.id, side: 'BUY', ticker: 'AAPL', currency: 'USD', shares: 14, price: 212.3, executedAt: `${d(3, 14)}T13:05` });
  await trade({ accountId: rrsp.id, side: 'BUY', ticker: 'ZAG.TO', currency: 'CAD', shares: 400, price: 13.92, executedAt: `${d(2, 20)}T11:30` });
  await trade({ accountId: rrsp.id, side: 'BUY', ticker: 'MSFT', currency: 'USD', shares: 6, price: 441.1, executedAt: `${d(4, 2)}T14:20` });
  await trade({ accountId: cash.id, side: 'BUY', ticker: 'SHOP.TO', currency: 'CAD', shares: 40, price: 98.5, executedAt: `${d(1, 22)}T10:02` });
  await trade({ accountId: cash.id, side: 'SELL', ticker: 'SHOP.TO', currency: 'CAD', shares: 40, price: 121.75, fee: 4.95, executedAt: `${d(5, 9)}T15:44` });

  await setPrice('VFV.TO', 'CAD', 131.62);
  await setPrice('XEQT.TO', 'CAD', 33.18);
  await setPrice('AAPL', 'USD', 198.45);
  await setPrice('ZAG.TO', 'CAD', 14.07);
  await setPrice('MSFT', 'USD', 468.9);

  const flow = (p: Omit<CashFlow, 'id'>) => saveCashFlow({ id: newId(), ...p });
  await flow({ accountId: tfsa.id, kind: 'DEPOSIT', amountCad: 7000, date: d(1, 3) });
  await flow({ accountId: tfsa.id, kind: 'DEPOSIT', amountCad: 2500, date: d(3, 10) });
  await flow({ accountId: tfsa.id, kind: 'WITHDRAWAL', amountCad: 800, date: d(6, 18) });
  await flow({ accountId: rrsp.id, kind: 'DEPOSIT', amountCad: 6000, date: d(2, 18) });
  await flow({ accountId: rrsp.id, kind: 'DEPOSIT', amountCad: 2800, date: d(4, 1) });
  await flow({ accountId: cash.id, kind: 'DEPOSIT', amountCad: 4000, date: d(1, 20) });

  await saveBaseline({ type: 'TFSA', roomCad: 14500, asOf: d(1, 1) });
  // Slightly over the deduction limit so the RRSP section shows the buffer state.
  await saveBaseline({ type: 'RRSP', roomCad: 8200, asOf: d(1, 1) });
  await updateSettings({ usdCadRate: 1.37, lastBackupAt: new Date().toISOString() });
  console.info(DEMO_SEED_MARKER);
}
