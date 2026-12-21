import { useEffect, useMemo, useRef, useState } from 'react';
import { deleteCashFlow, deleteTrade, saveCashFlow, saveTrade } from '../../db/repo';
import { formatMonth, formatShortDate, monthKey } from '../../domain/dates';
import { formatMoney, formatShares } from '../../domain/format';
import { CASH_FLOW_LABEL, type CashFlow, type Trade } from '../../domain/types';
import { AccountChips } from '../components/AccountChips';
import { Empty } from '../components/Empty';
import { SegmentedControl } from '../components/SegmentedControl';
import { StocksList } from './StocksList';
import { IconPlus } from '../components/Icons';
import { NavBar } from '../components/NavBar';
import { safeWrite, useErrorBanner } from '../components/ErrorBanner';
import { SwipeRow } from '../components/SwipeRow';
import { useToast } from '../components/Toast';
import type { EntryTarget } from '../entry/types';
import type { ScreenProps } from './types';

type Filter = 'ALL' | 'TRADES' | 'CASH' | 'TRANSFERS';
type Item =
  | { id: string; sortKey: string; kind: 'trade'; trade: Trade }
  | { id: string; sortKey: string; kind: 'cash'; flow: CashFlow };

const isTransfer = (f: CashFlow) => f.kind === 'TRANSFER_IN' || f.kind === 'TRANSFER_OUT';
const accountOf = (i: Item) => (i.kind === 'trade' ? i.trade.accountId : i.flow.accountId);
const matches = (i: Item, filter: Filter) =>
  filter === 'ALL' ||
  (filter === 'TRADES' && i.kind === 'trade') ||
  (filter === 'CASH' && i.kind === 'cash' && !isTransfer(i.flow)) ||
  (filter === 'TRANSFERS' && i.kind === 'cash' && isTransfer(i.flow));

export function ActivityScreen({ data, openEntry }: ScreenProps) {
  const toast = useToast();
  const { report } = useErrorBanner();
  const [accountId, setAccountId] = useState('ALL');
  const [filter, setFilter] = useState<Filter>('ALL');
  const names = useMemo(() => new Map(data.accounts.map((a) => [a.id, a.name])), [data.accounts]);

  const groups = useMemo(() => {
    const items: Item[] = [
      ...data.trades.map((t) => ({ id: t.id, sortKey: t.executedAt, kind: 'trade' as const, trade: t })),
      ...data.cashFlows.map((f) => ({ id: f.id, sortKey: f.date, kind: 'cash' as const, flow: f })),
    ]
      .filter((i) => (accountId === 'ALL' || accountOf(i) === accountId) && matches(i, filter))
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey));
    const out: [string, Item[]][] = [];
    for (const item of items) {
      const key = monthKey(item.sortKey);
      const last = out[out.length - 1];
      if (last && last[0] === key) last[1].push(item);
      else out.push([key, [item]]);
    }
    return out;
  }, [data.trades, data.cashFlows, accountId, filter]);

  // Rows that appear after the first load (a save, or an Undo) briefly highlight.
  const knownIds = useRef<Set<string> | null>(null);
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const ids = new Set([...data.trades.map((t) => t.id), ...data.cashFlows.map((f) => f.id)]);
    const previous = knownIds.current;
    knownIds.current = ids;
    if (!previous) return;
    const added = [...ids].filter((id) => !previous.has(id));
    if (added.length > 0) setFreshIds(new Set(added));
  }, [data.trades, data.cashFlows]);
  useEffect(() => {
    if (freshIds.size === 0) return;
    const timer = setTimeout(() => setFreshIds(new Set()), 900);
    return () => clearTimeout(timer);
  }, [freshIds]);

  const target = (i: Item): EntryTarget => (i.kind === 'trade' ? { kind: 'trade', trade: i.trade } : { kind: 'cash', flow: i.flow });

  async function remove(i: Item) {
    if (i.kind === 'trade') {
      if (!(await safeWrite(() => deleteTrade(i.id), report))) return;
      const trade = i.trade;
      toast('Trade deleted', () => { void safeWrite(() => saveTrade(trade), report); });
    } else {
      if (!(await safeWrite(() => deleteCashFlow(i.id), report))) return;
      const flow = i.flow;
      toast(`${CASH_FLOW_LABEL[flow.kind]} deleted`, () => { void safeWrite(() => saveCashFlow(flow), report); });
    }
  }

  const hasAny = data.trades.length + data.cashFlows.length > 0;
  // DEV ONLY: `?view=stocks` opens the Stocks view, for screenshots.
  const [view, setView] = useState<'history' | 'stocks'>(() =>
    import.meta.env.DEV && new URLSearchParams(location.search).get('view') === 'stocks' ? 'stocks' : 'history');
  const visibleTrades = useMemo(
    () => (accountId === 'ALL' ? data.trades : data.trades.filter((t) => t.accountId === accountId)),
    [data.trades, accountId],
  );

  return (
    <div className="screen">
      <NavBar
        title="Activity"
        trailing={
          <button type="button" className="nav-action" aria-label="Add Activity" disabled={data.accounts.length === 0} onClick={() => openEntry({ kind: 'new' })}>
            <IconPlus />
          </button>
        }
      />
      {data.accounts.length === 0 ? (
        <Empty title="No accounts yet" body="Add an account in Settings to start recording activity." />
      ) : (
        <>
          <div className="sheet-section">
            <SegmentedControl label="Activity view" value={view} onChange={setView}
              options={[{ value: 'history', label: 'History' }, { value: 'stocks', label: 'Stocks' }]} />
          </div>
          <AccountChips accounts={data.accounts} value={accountId} onChange={setAccountId} />
          {view === 'stocks' ? <StocksList trades={visibleTrades} /> : (<>
          <div className="filters">
            <label className="visually-hidden" htmlFor="f-kind">Show</label>
            <select id="f-kind" className="pill" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              <option value="ALL">All activity</option>
              <option value="TRADES">Trades</option>
              <option value="CASH">Deposits &amp; withdrawals</option>
              <option value="TRANSFERS">Transfers</option>
            </select>
          </div>
          {groups.length === 0 ? (
            hasAny
              ? <Empty title="Nothing matches" body="Try a different account or filter." />
              : <Empty title="No activity yet" body="Tap + to record your first trade or deposit." />
          ) : (
            groups.map(([key, items]) => (
              <section key={key}>
                <h2 className="section-header">{formatMonth(key)}</h2>
                <div className="group">
                  {items.map((i) => (
                    <SwipeRow key={i.id} fresh={freshIds.has(i.id)} onTap={() => openEntry(target(i))} actions={[
                      { label: 'Edit', tone: 'edit', onAction: () => openEntry(target(i)) },
                      { label: 'Delete', tone: 'delete', onAction: () => void remove(i) },
                    ]}>
                      {i.kind === 'trade' ? (
                        <>
                          <span className="row-main">
                            <span className="row-title">{i.trade.side === 'BUY' ? 'Buy' : 'Sell'} {i.trade.ticker}</span>
                            <span className="row-sub num">
                              {formatShares(i.trade.shares)} @ {formatMoney(i.trade.price, i.trade.currency)}, {names.get(i.trade.accountId)}
                            </span>
                          </span>
                          <span className="row-trailing">
                            <span className="row-title num">
                              {formatMoney(
                                i.trade.side === 'BUY'
                                  ? i.trade.shares * i.trade.price + i.trade.fee
                                  : i.trade.shares * i.trade.price - i.trade.fee,
                                i.trade.currency,
                              )}
                            </span>
                            <span className="row-sub">{formatShortDate(i.trade.executedAt)}</span>
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="row-main">
                            <span className="row-title">{CASH_FLOW_LABEL[i.flow.kind]}</span>
                            <span className="row-sub">{names.get(i.flow.accountId)}</span>
                          </span>
                          <span className="row-trailing">
                            <span className="row-title num">{formatMoney(i.flow.amountCad)}</span>
                            <span className="row-sub">{formatShortDate(i.flow.date)}</span>
                          </span>
                        </>
                      )}
                    </SwipeRow>
                  ))}
                </div>
              </section>
            ))
          )}
          </>)}
        </>
      )}
    </div>
  );
}
