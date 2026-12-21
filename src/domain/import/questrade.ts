import { Positions } from './positions';
import {
  BrokerFileError, folioType, num, roundTo, type BrokerAccount, type BrokerParse, type ImportFlow, type ImportTrade,
} from './types';

export const QT_COLUMNS = ['Transaction Date', 'Action', 'Symbol', 'Description', 'Quantity', 'Price', 'Commission', 'Net Amount',
  'Currency', 'Account #', 'Activity Type', 'Account Type'] as const;

/** Questrade's internal symbols -> Folio tickers. G036247 is DLR.U (the USD listing). */
const QT_SYM: Record<string, [string, 'CAD' | 'USD']> = { G036247: ['DLR.U.TO', 'USD'], 'DLR.TO': ['DLR.TO', 'CAD'] };

const UNTRACKED: Record<string, string> = {
  Dividends: 'dividends', 'FX conversion': 'currency conversions', 'Fees and rebates': 'fees', Interest: 'interest',
};

type Row = Record<string, string>;

/** "2026-10-29 12:00:00 AM" -> "2026-10-29"; an Excel date serial (e.g. 46324) also works. */
export function qtDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  if (/^\d+(\.\d+)?$/.test(value)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(value)) * 86_400_000);
    return d.toISOString().slice(0, 10); // a UTC calendar date, so toISOString is exact here
  }
  const us = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (us) return `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
  throw new BrokerFileError(`Folio can’t read the date “${value}”.`);
}

const ORDER: Record<string, number> = { Trades: 0, Deposits: 1, Withdrawals: 1, Other: 2 };

/** Parses a Questrade activities export (rows from the XLSX, or the same columns as CSV). */
export function parseQuestrade(records: Row[]): BrokerParse {
  if (records.length > 0 && !QT_COLUMNS.every((c) => c in records[0])) {
    throw new BrokerFileError('This Questrade file is missing columns Folio needs.');
  }
  const dated = records.filter((r) => r['Transaction Date'])
    .map((r): Row => ({ ...r, date: qtDate(r['Transaction Date']) }));
  // Same order as the original script: by transaction date, then trades before cash before journals.
  const rows = [...dated]
    .sort((a, b) => (a['Transaction Date'] < b['Transaction Date'] ? -1 : a['Transaction Date'] > b['Transaction Date'] ? 1 : 0))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (ORDER[a['Activity Type']] ?? 3) - (ORDER[b['Activity Type']] ?? 3)));

  const accounts = new Map<string, BrokerAccount>();
  const trades: ImportTrade[] = [];
  const flows: ImportFlow[] = [];
  const untrackedKinds = new Set<string>();
  let untracked = 0;
  const pos = new Positions();
  const skip = (kind: string) => { untracked++; untrackedKinds.add(kind); };
  const addTrade = (t: ImportTrade) => {
    trades.push({ ...t, shares: roundTo(t.shares, 6), price: roundTo(t.price, 6), fee: roundTo(t.fee, 4) });
    pos.track(`${t.ref}|${t.ticker}|${t.currency}`, t.side, t.shares, t.price, t.fee);
  };

  // Journal fees (fee + HST) belong to that day's currency journal.
  const journalFee = new Map<string, number>();
  for (const r of rows) {
    if (r.Action === 'FCH' && r.Description.includes('JOURNAL')) {
      const key = `${r['Account #']}|${r.date}`;
      journalFee.set(key, (journalFee.get(key) ?? 0) + Math.abs(num(r['Net Amount'])));
    }
  }

  for (const r of rows) {
    const ref = `qt:${r['Account #']}`;
    if (!accounts.has(ref)) {
      accounts.set(ref, {
        ref, broker: 'Questrade', label: `Questrade ${r['Account Type']} ending …${r['Account #'].slice(-2)}`, type: folioType(r['Account Type']),
      });
    }
    const d = r.date;
    const activity = r['Activity Type'];
    if (activity === 'Deposits') {
      flows.push({ ref, kind: 'DEPOSIT', amountCad: roundTo(Math.abs(num(r['Net Amount'])), 2), date: d, note: 'Contribution' });
    } else if (activity === 'Withdrawals') {
      flows.push({
        ref, kind: 'WITHDRAWAL', amountCad: roundTo(Math.abs(num(r['Net Amount'])), 2), date: d,
        ...(r.Description ? { note: r.Description } : {}),
      });
    } else if (activity === 'Trades') {
      const [ticker, currency] = QT_SYM[r.Symbol] ?? [r.Symbol, r.Currency === 'USD' ? 'USD' : 'CAD'];
      addTrade({
        ref, side: r.Action === 'Buy' ? 'BUY' : 'SELL', ticker, currency, shares: Math.abs(num(r.Quantity)), price: num(r.Price),
        fee: Math.abs(num(r.Commission)), executedAt: `${d}T09:30`,
      });
    } else if (r.Action === 'BRW') {
      // A currency journal is two BRW rows; the incoming leg (quantity > 0) carries the book value.
      const qty = num(r.Quantity);
      if (qty <= 0) continue;
      const book = num(r.Description.match(/BOOK VALUE: \$([\d.,]+)/)?.[1]);
      const feeKey = `${r['Account #']}|${d}`;
      const fee = journalFee.get(feeKey) ?? 0;
      journalFee.delete(feeKey);
      const executedAt = `${d}T16:00`;
      if (r.Description.includes('FROM CAD')) { // DLR.TO (CAD) -> DLR.U (USD); book value is in USD
        const cad = pos.avg(`${ref}|DLR.TO|CAD`);
        addTrade({ ref, side: 'SELL', ticker: 'DLR.TO', currency: 'CAD', shares: qty, price: cad, fee: 0, executedAt,
          note: 'Moved to DLR.U (Norbert’s gambit) at book value' });
        addTrade({ ref, side: 'BUY', ticker: 'DLR.U.TO', currency: 'USD', shares: qty, price: book / qty, fee: 0, executedAt,
          note: 'From DLR at book value' });
      } else { // DLR.U (USD) -> DLR.TO (CAD); book value is in CAD
        const usd = pos.avg(`${ref}|DLR.U.TO|USD`);
        addTrade({ ref, side: 'SELL', ticker: 'DLR.U.TO', currency: 'USD', shares: qty, price: usd, fee: 0, executedAt,
          note: 'Moved to DLR (Norbert’s gambit) at book value' });
        addTrade({ ref, side: 'BUY', ticker: 'DLR.TO', currency: 'CAD', shares: qty, price: book / qty, fee, executedAt,
          note: `From DLR.U at book value; journal fee $${fee.toFixed(2)} CAD` });
      }
    } else if (r.Action === 'FCH' && r.Description.includes('JOURNAL')) {
      // Folded into the journal above.
    } else if (r.Action === 'LFJ') {
      skip('securities lending');
    } else {
      skip(UNTRACKED[activity] ?? 'other activity');
    }
  }
  return { broker: 'Questrade', accounts: [...accounts.values()], trades, flows, untracked, untrackedKinds: [...untrackedKinds] };
}
