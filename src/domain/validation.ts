import { formatShares } from './format';
import { EPS, sharesHeldAt } from './holdings';
import type { CashFlow, CashFlowKind, Currency, Trade } from './types';

export interface TradeDraft {
  accountId: string;
  side: 'BUY' | 'SELL';
  ticker: string;
  currency: Currency;
  shares: string;
  price: string;
  fee: string;
  executedAt: string;
  note: string;
}

export interface CashDraft {
  accountId: string;
  kind: CashFlowKind;
  amount: string;
  date: string;
  note: string;
}

export type Errors<T> = Partial<Record<keyof T, string>>;

/**
 * Parses a user-typed amount. A lone comma followed by 1–2 trailing digits (and no '.') is a decimal
 * comma ("1,5" → 1.5, "12,50" → 12.5); any other comma is a thousands separator ("1,500" → 1500).
 */
export function parseAmount(s: string): number | null {
  let t = s.replace(/[$\s]/g, '');
  t = !t.includes('.') && /^[^,]*,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const normalizeTicker = (s: string): string => s.trim().toUpperCase();
const TICKER_RE = /^[A-Z0-9][A-Z0-9.-]{0,14}$/;
/** Local datetime as emitted by <input type="datetime-local">: "YYYY-MM-DDTHH:mm", optionally with ":ss". */
export const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
/** Local date: "YYYY-MM-DD". */
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ValidationContext {
  accountIds: readonly string[];
}

const knownAccount = (id: string, ctx: ValidationContext): boolean => id !== '' && ctx.accountIds.includes(id);

const parseFee = (s: string): number | null => (s.trim() === '' ? 0 : parseAmount(s));

export function validateTrade(
  d: TradeDraft, ctx: ValidationContext & { trades: Trade[]; editingId?: string },
): Errors<TradeDraft> {
  const e: Errors<TradeDraft> = {};
  if (!knownAccount(d.accountId, ctx)) e.accountId = 'Choose an account.';
  const ticker = normalizeTicker(d.ticker);
  if (!TICKER_RE.test(ticker)) e.ticker = 'Enter a ticker like VFV.TO or AAPL.';
  const shares = parseAmount(d.shares);
  if (shares === null || shares <= 0) e.shares = 'Enter a number of shares greater than 0.';
  const price = parseAmount(d.price);
  if (price === null || price < 0) e.price = 'Enter the price per share.';
  const fee = parseFee(d.fee);
  if (fee === null || fee < 0) e.fee = 'Enter a fee of 0 or more, or leave it blank.';
  if (!DATETIME_RE.test(d.executedAt)) e.executedAt = 'Choose the date and time of the trade.';
  if (d.side === 'SELL' && shares !== null && !e.accountId && !e.ticker && !e.shares && !e.executedAt) {
    const held = sharesHeldAt(ctx.trades, d.accountId, ticker, d.currency, d.executedAt, ctx.editingId);
    if (shares > held + EPS) e.shares = `You held ${formatShares(held)} shares of ${ticker} at that time.`;
  }
  return e;
}

export function draftToTrade(d: TradeDraft, id: string): Trade {
  const note = d.note.trim();
  return {
    id,
    accountId: d.accountId,
    side: d.side,
    ticker: normalizeTicker(d.ticker),
    currency: d.currency,
    shares: parseAmount(d.shares)!,
    price: parseAmount(d.price)!,
    fee: parseFee(d.fee)!,
    executedAt: d.executedAt,
    ...(note ? { note } : {}),
  };
}

export function tradeToDraft(t: Trade): TradeDraft {
  return {
    accountId: t.accountId, side: t.side, ticker: t.ticker, currency: t.currency,
    shares: String(t.shares), price: String(t.price), fee: t.fee ? String(t.fee) : '',
    executedAt: t.executedAt, note: t.note ?? '',
  };
}

export function validateCash(d: CashDraft, ctx: ValidationContext): Errors<CashDraft> {
  const e: Errors<CashDraft> = {};
  if (!knownAccount(d.accountId, ctx)) e.accountId = 'Choose an account.';
  const amount = parseAmount(d.amount);
  if (amount === null || amount <= 0) e.amount = 'Enter an amount greater than 0.';
  if (!DATE_RE.test(d.date)) e.date = 'Choose a date.';
  return e;
}

export function draftToCashFlow(d: CashDraft, id: string): CashFlow {
  const note = d.note.trim();
  return {
    id, accountId: d.accountId, kind: d.kind, amountCad: parseAmount(d.amount)!, date: d.date,
    ...(note ? { note } : {}),
  };
}

export function cashFlowToDraft(c: CashFlow): CashDraft {
  return { accountId: c.accountId, kind: c.kind, amount: String(c.amountCad), date: c.date, note: c.note ?? '' };
}
