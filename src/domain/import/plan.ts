import type { CashFlow, Trade } from '../types';
import type { BrokerParse, ImportTrade } from './types';

/** Content keys: trades ignore price (recomputed journal legs still match); cash flows compare to the cent. */
const tradeKey = (accountId: string, t: Pick<Trade, 'executedAt' | 'side' | 'ticker' | 'currency' | 'shares'>) =>
  [accountId, t.executedAt.slice(0, 10), t.side, t.ticker, t.currency, t.shares.toFixed(4)].join('|');
const flowKey = (accountId: string, f: Pick<CashFlow, 'date' | 'kind' | 'amountCad'>) =>
  [accountId, f.date, f.kind, f.amountCad.toFixed(2)].join('|');

/** FNV-1a, 32-bit, as 8 hex digits. Enough to make import ids stable; dedupe is by content, not by id. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Share counts are rounded to 6 decimals, so compare holdings with a little slack. */
const SHARE_SLACK = 1e-6;

export interface SkippedItem { reason: string; trade: ImportTrade }

export interface ImportPlan {
  trades: Trade[];
  flows: CashFlow[];
  /** Records in the file that Folio already has. */
  existing: number;
  skipped: SkippedItem[];
}

/**
 * Works out what to add: maps broker accounts to Folio accounts (`accountFor`), drops anything Folio already has
 * (as a multiset, so two identical same-day rows each count once), and skips sales that would sell more than is held.
 */
export function planImport(
  parse: BrokerParse,
  accountFor: Record<string, string>,
  current: { trades: Trade[]; cashFlows: CashFlow[] },
): ImportPlan {
  const targets = new Set(Object.values(accountFor));
  const have = new Map<string, number>();
  const bump = (key: string) => have.set(key, (have.get(key) ?? 0) + 1);
  for (const t of current.trades) if (targets.has(t.accountId)) bump(tradeKey(t.accountId, t));
  for (const f of current.cashFlows) if (targets.has(f.accountId)) bump(flowKey(f.accountId, f));

  const seen = new Map<string, number>();
  let existing = 0;
  /** True if this occurrence is new; also returns the occurrence index used for the id. */
  const claim = (key: string): [boolean, number] => {
    const occurrence = seen.get(key) ?? 0;
    seen.set(key, occurrence + 1);
    const left = have.get(key) ?? 0;
    if (left > 0) {
      have.set(key, left - 1);
      existing++;
      return [false, occurrence];
    }
    return [true, occurrence];
  };

  const newTrades: { trade: Trade; source: ImportTrade }[] = [];
  for (const src of parse.trades) {
    const accountId = accountFor[src.ref];
    if (!accountId) continue;
    const key = tradeKey(accountId, src);
    const [fresh, occurrence] = claim(key);
    if (!fresh) continue;
    const { ref, ...rest } = src;
    newTrades.push({ trade: { ...rest, id: `imp:${ref}:${hash(key)}:${occurrence}`, accountId }, source: src });
  }
  const flows: CashFlow[] = [];
  for (const src of parse.flows) {
    const accountId = accountFor[src.ref];
    if (!accountId) continue;
    const key = flowKey(accountId, src);
    const [fresh, occurrence] = claim(key);
    if (!fresh) continue;
    const { ref, ...rest } = src;
    flows.push({ ...rest, id: `imp:${ref}:${hash(key)}:${occurrence}`, accountId });
  }

  // Replay existing + new trades in time order; a new sale of more shares than are held is skipped.
  const skipped: SkippedItem[] = [];
  const isNew = new Set(newTrades.map((n) => n.trade.id));
  const sources = new Map(newTrades.map((n) => [n.trade.id, n.source]));
  const timeline = [
    ...current.trades.filter((t) => targets.has(t.accountId)),
    ...newTrades.map((n) => n.trade),
  ].sort((a, b) => (a.executedAt < b.executedAt ? -1 : a.executedAt > b.executedAt ? 1 : 0));
  const held = new Map<string, number>();
  const dropped = new Set<string>();
  for (const t of timeline) {
    const key = `${t.accountId}|${t.ticker}|${t.currency}`;
    const shares = held.get(key) ?? 0;
    if (t.side === 'SELL' && isNew.has(t.id) && t.shares > shares + SHARE_SLACK) {
      dropped.add(t.id);
      skipped.push({ reason: 'no matching buy', trade: sources.get(t.id)! });
      continue;
    }
    held.set(key, shares + (t.side === 'BUY' ? t.shares : -t.shares));
  }
  const trades = newTrades.map((n) => n.trade).filter((t) => !dropped.has(t.id));
  return { trades, flows, existing, skipped };
}
