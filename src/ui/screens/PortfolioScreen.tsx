import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { needsBackup } from '../../domain/backup';
import { formatMoney, formatShares } from '../../domain/format';
import { EPS, computeHoldings, portfolioTotals, toCad, valueHolding } from '../../domain/holdings';
import { useExportBackup } from '../backupActions';
import { Delta, PctDelta } from '../components/Delta';
import { Empty } from '../components/Empty';
import { IconChevronRight } from '../components/Icons';
import { Money } from '../components/Money';
import { NavBar } from '../components/NavBar';
import { HoldingDetail } from './HoldingDetail';
import type { ScreenProps } from './types';

export function PortfolioScreen({ data, openEntry, goTo }: ScreenProps) {
  const onExport = useExportBackup();
  const [accountId, setAccountId] = useState('ALL');
  // DEV ONLY: `?holding=VFV.TO` opens that holding's detail, for screenshots.
  const [selectedKey, setSelectedKey] = useState<string | null>(() => {
    const ticker = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('holding') : null;
    return ticker ? (computeHoldings(data.trades).find((h) => h.ticker === ticker)?.key ?? null) : null;
  });
  const rate = data.settings.usdCadRate;
  const names = useMemo(() => new Map(data.accounts.map((a) => [a.id, a.name])), [data.accounts]);

  const holdings = useMemo(
    () => computeHoldings(accountId === 'ALL' ? data.trades : data.trades.filter((t) => t.accountId === accountId)),
    [data.trades, accountId],
  );
  const totals = useMemo(() => portfolioTotals(holdings, data.priceMap, rate), [holdings, data.priceMap, rate]);
  const open = holdings
    .filter((h) => h.shares > EPS)
    .map((h) => ({ h, v: valueHolding(h, data.priceMap.get(h.ticker)) }))
    .sort((a, b) => toCad(b.v.marketValue ?? b.h.totalCost, b.h.currency, rate) - toCad(a.v.marketValue ?? a.h.totalCost, a.h.currency, rate));
  const closed = holdings.filter((h) => h.shares <= EPS);

  // Detail opens at the top; Back returns to where the list was.
  const listScrollY = useRef<number | null>(null);
  const openHolding = (key: string) => {
    listScrollY.current = window.scrollY;
    setSelectedKey(key);
  };
  useLayoutEffect(() => {
    if (selectedKey !== null) {
      window.scrollTo(0, 0);
    } else if (listScrollY.current !== null) {
      window.scrollTo(0, listScrollY.current);
      listScrollY.current = null;
    }
  }, [selectedKey]);

  const selected = holdings.find((h) => h.key === selectedKey);
  if (selected) {
    return <HoldingDetail holding={selected} data={data} onBack={() => setSelectedKey(null)} openEntry={openEntry} />;
  }

  const showBackup = needsBackup(data.settings.lastBackupAt) && data.trades.length + data.cashFlows.length > 0;

  return (
    <div className="screen">
      <NavBar title="Portfolio" />
      {showBackup && (
        <div className="banner" role="note">
          <span className="row-main">Back up your data — it only lives on this iPhone.</span>
          <button type="button" className="btn btn-primary" onClick={() => void onExport()}>Export</button>
        </div>
      )}
      {data.trades.length === 0 ? (
        <Empty
          title="No holdings yet"
          body="Record a buy in Activity to see it here."
          action={
            data.accounts.length > 0
              ? <button type="button" className="btn btn-primary" onClick={() => openEntry({ kind: 'new' })}>Add Trade</button>
              : <button type="button" className="btn btn-primary" onClick={() => goTo('settings')}>Add Account</button>
          }
        />
      ) : (
        <>
          {data.accounts.length > 1 && (
            <div className="filters">
              <label className="visually-hidden" htmlFor="p-account">Account</label>
              <select id="p-account" className="pill" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="ALL">All Accounts</option>
                {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          )}
          <section className="hero" aria-label="Portfolio total">
            <Money amount={totals.valueCad} className="hero-value" />
            <div className="hero-sub">
              <Delta amount={totals.unrealizedCad} pct={totals.unrealizedPct} /> <span className="muted">unrealized</span>
            </div>
            <p className="footnote">
              USD converted at {rate} CAD.
              {totals.unpricedCount > 0 && ` ${totals.unpricedCount} without a price ${totals.unpricedCount === 1 ? 'is' : 'are'} counted at cost.`}
            </p>
          </section>

          <h2 className="section-header">Holdings</h2>
          {open.length === 0 ? (
            <p className="section-footer">No open positions.</p>
          ) : (
            <div className="group">
              {open.map(({ h, v }) => (
                <button key={h.key} type="button" className="row row-button" onClick={() => openHolding(h.key)}>
                  <span className="row-main">
                    <span className="row-title">{h.ticker}</span>
                    <span className="row-sub num">{formatShares(h.shares)} shares{accountId === 'ALL' && `, ${names.get(h.accountId)}`}</span>
                    {h.invalid && <span className="row-sub loss">Check trades: a sell exceeds shares held</span>}
                  </span>
                  <span className="row-trailing">
                    {v.marketValue === null ? (
                      <>
                        <span className="row-title num">{formatMoney(h.totalCost, h.currency)}</span>
                        <span className="row-sub">No price</span>
                      </>
                    ) : (
                      <>
                        <span className="row-title num">{formatMoney(v.marketValue, h.currency)}</span>
                        <span className="row-sub">{v.unrealizedPct !== null && <PctDelta value={v.unrealizedPct} />}</span>
                      </>
                    )}
                  </span>
                  <IconChevronRight />
                </button>
              ))}
            </div>
          )}

          {closed.length > 0 && (
            <>
              <h2 className="section-header">Closed positions</h2>
              <div className="group">
                {closed.map((h) => (
                  <button key={h.key} type="button" className="row row-button" onClick={() => openHolding(h.key)}>
                    <span className="row-main">
                      <span className="row-title">{h.ticker}</span>
                      <span className="row-sub">Sold, {names.get(h.accountId)}</span>
                    </span>
                    <span className="row-trailing"><Delta amount={h.realized} pct={null} currency={h.currency} /></span>
                    <IconChevronRight />
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
