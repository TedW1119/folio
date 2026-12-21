import { Positions } from './positions';
import {
  BrokerFileError, folioType, num, roundTo, type BrokerAccount, type BrokerParse, type ImportFlow, type ImportTrade,
} from './types';

export const WS_COLUMNS = ['effective_date', 'effective_time', 'account_id', 'account_type', 'activity_type', 'activity_sub_type',
  'description', 'symbol', 'currency', 'quantity', 'unit_price', 'commission', 'net_cash_amount'] as const;

/** CAD-listed symbols -> unambiguous tickers (CDRs on Cboe Canada get .NE so they don't clash with US listings). CAD trades only. */
export const CAD_TICKER: Record<string, string> = {
  VFV: 'VFV.TO', DLR: 'DLR.TO', PNG: 'PNG.V', CGX: 'CGX.TO', AMZN: 'AMZN.NE', META: 'META.NE', NVDA: 'NVDA.NE',
};

const UNTRACKED: Record<string, string> = {
  Interest: 'interest', Dividend: 'dividends', Tax: 'taxes', Fee: 'fees', FxExchange: 'currency conversions',
};

/** "ABCD  270115C00042500" -> "ABCD 01/15/27 $42.5C" (OCC symbol: root, YYMMDD, C/P, strike x 1000). */
export function optionTicker(sym: string): string {
  const m = sym.match(/^(\w+)\s+(\d{2})(\d{2})(\d{2})([CP])(\d{5})(\d{3})/);
  if (!m) return sym.trim();
  const [, root, yy, mm, dd, cp, whole, frac] = m;
  const strike = Number(whole) + Number(frac) / 1000;
  return `${root} ${mm}/${dd}/${yy} $${strike}${cp}`;
}

const accountLabel = (id: string, type: string) => `Wealthsimple ${type} ending …${id.replace(/(CAD|USD)$/, '').slice(-2)}`;

type Row = Record<string, string>;

/** Same order as the original script: by effective date, then time; ties keep file order. */
function byEffective(a: Row, b: Row): number {
  if (a.effective_date !== b.effective_date) return a.effective_date < b.effective_date ? -1 : 1;
  if (a.effective_time !== b.effective_time) return a.effective_time < b.effective_time ? -1 : 1;
  return 0;
}

/** Parses a Wealthsimple activities export (CSV records). Mirrors the rules the initial import used. */
export function parseWealthsimple(records: Row[]): BrokerParse {
  if (records.length > 0 && !WS_COLUMNS.every((c) => c in records[0])) {
    throw new BrokerFileError('This Wealthsimple file is missing columns Folio needs.');
  }
  const rows = [...records].sort(byEffective);
  const accounts = new Map<string, BrokerAccount>();
  const trades: ImportTrade[] = [];
  const flows: ImportFlow[] = [];
  const untrackedKinds = new Set<string>();
  let untracked = 0;
  const pos = new Positions();
  const swaps = new Map<string, { qty?: number; fee?: number; done?: boolean }>();

  const when = (r: Row) => {
    const d = r.description.match(/executed at (\d{4}-\d{2}-\d{2})/)?.[1] ?? r.effective_date;
    return `${d}T${r.effective_time.slice(0, 5) || '09:30'}`;
  };
  const addTrade = (t: ImportTrade) => {
    trades.push({ ...t, shares: roundTo(t.shares, 6), price: roundTo(t.price, 6), fee: roundTo(t.fee, 4) });
    pos.track(`${t.ref}|${t.ticker}|${t.currency}`, t.side, t.shares, t.price, t.fee);
  };

  for (const r of rows) {
    const ref = `ws:${r.account_id}`;
    const type = folioType(r.account_type);
    if (!accounts.has(ref)) accounts.set(ref, { ref, broker: 'Wealthsimple', label: accountLabel(r.account_id, r.account_type), type });
    const at = r.activity_type;

    if (at === 'MoneyMovement') {
      const amt = num(r.net_cash_amount);
      // Transfers between registered accounts aren't contributions; non-registered keeps them as cash in or out.
      if (type === 'NONREG' || r.activity_sub_type !== 'TRANSFER') {
        const note = r.description.split(' (')[0];
        flows.push({
          ref, kind: amt > 0 ? 'DEPOSIT' : 'WITHDRAWAL', amountCad: roundTo(Math.abs(amt), 2), date: when(r).slice(0, 10),
          ...(note ? { note } : {}),
        });
      } else {
        untracked++;
        untrackedKinds.add('transfers between accounts');
      }
    } else if (at === 'Trade') {
      const sym = r.symbol;
      const usd = r.description.includes('FX Rate') || r.currency === 'USD';
      let ticker: string;
      let currency: 'CAD' | 'USD';
      if (sym.trim().includes(' ')) { ticker = optionTicker(sym); currency = 'USD'; }
      else if (usd) { ticker = sym === 'DLR.U' ? 'DLR.U.TO' : sym; currency = 'USD'; }
      else { ticker = CAD_TICKER[sym] ?? sym; currency = 'CAD'; }
      const side = r.activity_sub_type === 'SELL' ? 'SELL' : 'BUY';
      addTrade({
        ref, side, ticker, currency, shares: Math.abs(num(r.quantity)), price: num(r.unit_price), fee: num(r.commission),
        executedAt: when(r),
      });
    } else if (at === 'OptionExpiry') {
      addTrade({
        ref, side: 'SELL', ticker: optionTicker(r.symbol), currency: 'USD', shares: Math.abs(num(r.quantity)), price: 0, fee: 0,
        executedAt: when(r), note: 'Expired worthless',
      });
    } else if (at === 'ListingSwap') {
      // DLR -> DLR.U (Norbert's gambit): a DLR row (shares out), a DLR.U row (shares in) and a fee row (no symbol).
      const key = `${ref}|${r.effective_date}`;
      const s = swaps.get(key) ?? {};
      if (r.symbol === 'DLR') s.qty = Math.abs(num(r.quantity));
      else if (r.symbol === '') s.fee = Math.abs(num(r.net_cash_amount));
      swaps.set(key, s);
      if (s.qty !== undefined && s.fee !== undefined && !s.done) {
        // Wealthsimple's FX rate: from the first DLR.U trade in this account on or after the journal date.
        const fxRow = rows.find((x) => x.effective_date >= r.effective_date && x.account_id === r.account_id
          && x.symbol === 'DLR.U' && x.activity_type === 'Trade');
        const fx = Number(fxRow?.description.match(/FX Rate: ([\d.]+)/)?.[1]);
        if (!fx) throw new BrokerFileError('A DLR to DLR.U journal has no later DLR.U trade to take the exchange rate from.');
        const cad = pos.avg(`${ref}|DLR.TO|CAD`);
        const executedAt = `${r.effective_date}T09:30`;
        addTrade({
          ref, side: 'SELL', ticker: 'DLR.TO', currency: 'CAD', shares: s.qty, price: cad, fee: 0, executedAt,
          note: 'Moved to DLR.U (Norbert’s gambit) at book value',
        });
        addTrade({
          ref, side: 'BUY', ticker: 'DLR.U.TO', currency: 'USD', shares: s.qty, price: cad / fx, fee: s.fee / fx, executedAt,
          note: `From DLR at book value, FX ${fx}; journal fee $${s.fee.toFixed(2)} CAD`,
        });
        s.done = true;
      }
    } else {
      untracked++;
      untrackedKinds.add(UNTRACKED[at] ?? 'other activity');
    }
  }
  return { broker: 'Wealthsimple', accounts: [...accounts.values()], trades, flows, untracked, untrackedKinds: [...untrackedKinds] };
}
