import { useEffect, useRef, useState, type FormEvent } from 'react';
import { setPrice } from '../../db/repo';
import { formatInstant, formatShortDate } from '../../domain/dates';
import { formatMoney, formatShares } from '../../domain/format';
import { valueHolding, type Holding } from '../../domain/holdings';
import { parseAmount } from '../../domain/validation';
import { Delta } from '../components/Delta';
import { useRun } from '../components/ErrorBanner';
import { Field, InfoRow } from '../components/Form';
import { IconChevronLeft } from '../components/Icons';
import { Money } from '../components/Money';
import { NavBar } from '../components/NavBar';
import { useToast } from '../components/Toast';
import type { EntryTarget } from '../entry/types';
import type { AppDataView } from '../useAppData';

interface Props {
  holding: Holding;
  data: AppDataView;
  onBack: () => void;
  openEntry: (target: EntryTarget) => void;
}

export function HoldingDetail({ holding: h, data, onBack, openEntry }: Props) {
  const toast = useToast();
  const { run, busy } = useRun();
  const price = data.priceMap.get(h.ticker);
  const v = valueHolding(h, price);
  const storedPrice = price && price.currency === h.currency ? String(price.price) : '';
  const [priceText, setPriceText] = useState(storedPrice);
  const priceInput = useRef<HTMLInputElement>(null);
  // Pick up a price saved elsewhere (e.g. a new trade), unless the user is editing the field.
  const updatedAt = price?.updatedAt;
  useEffect(() => {
    if (document.activeElement !== priceInput.current) setPriceText(storedPrice);
    // Keyed on updatedAt only: resync when the stored price changes, not on every keystroke.
  }, [updatedAt]);
  const [priceError, setPriceError] = useState('');
  const account = data.accounts.find((a) => a.id === h.accountId);

  async function savePrice(e: FormEvent) {
    e.preventDefault();
    const p = parseAmount(priceText);
    if (p === null || p < 0) {
      setPriceError('Enter a price of 0 or more.');
      return;
    }
    setPriceError('');
    if (await run(() => setPrice(h.ticker, h.currency, p))) toast(`${h.ticker} price updated`);
  }

  return (
    <div className="screen">
      <NavBar
        title={h.ticker}
        leading={
          <button type="button" className="nav-action" aria-label="Back to Portfolio" onClick={onBack}>
            <IconChevronLeft />Portfolio
          </button>
        }
      />
      <p className="footnote">{account?.name}, priced in {h.currency}</p>
      <section className="hero" aria-label="Market value">
        <Money amount={v.marketValue ?? h.totalCost} currency={h.currency} className="hero-value" />
        <div className="hero-sub">
          {v.unrealized === null
            ? <span className="muted">Book cost. Enter a price to see market value.</span>
            : <><Delta amount={v.unrealized} pct={v.unrealizedPct} currency={h.currency} /> <span className="muted">unrealized</span></>}
        </div>
      </section>
      {h.invalid && (
        <p className="banner banner-error" role="alert">
          A sell is larger than the shares held at that time. Check this holding’s trades.
        </p>
      )}
      <h2 className="section-header">Position</h2>
      <div className="group">
        <InfoRow label="Shares" value={formatShares(h.shares)} />
        <InfoRow label="Average cost" value={formatMoney(h.avgCost, h.currency)} />
        <InfoRow label="Book cost" value={formatMoney(h.totalCost, h.currency)} />
        <InfoRow label="Realized gain" value={<Delta amount={h.realized} pct={h.realizedPct} currency={h.currency} />} />
      </div>

      <h2 className="section-header">Current price</h2>
      <form className="group" onSubmit={savePrice} noValidate>
        <Field id="h-price" label={`Price (${h.currency})`} error={priceError}>
          <input id="h-price" ref={priceInput} inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value)} placeholder="0.00" />
        </Field>
        <div className="row"><button type="submit" className="btn btn-plain" disabled={busy}>Update Price</button></div>
      </form>
      <p className="section-footer">
        {price ? `Updated ${formatInstant(price.updatedAt)}.` : 'No price yet. Enter the latest price to see market value.'}
      </p>

      <h2 className="section-header">Trades</h2>
      <div className="group">
        {[...h.trades].reverse().map((t) => {
          const sale = t.side === 'SELL' ? h.sales.find((s) => s.tradeId === t.id) : undefined;
          return (
            <button key={t.id} type="button" className="row row-button" onClick={() => openEntry({ kind: 'trade', trade: t })}>
              <span className="row-main">
                <span className="row-title">{t.side === 'BUY' ? 'Buy' : 'Sell'} {formatShares(t.shares)} @ {formatMoney(t.price, t.currency)}</span>
                <span className="row-sub">{formatShortDate(t.executedAt)}, {t.executedAt.slice(0, 4)}</span>
              </span>
              {sale && (
                <span className="row-trailing">
                  <Delta amount={sale.gain} pct={sale.gainPct} currency={t.currency} />
                  <span className="row-sub">bought at {formatMoney(sale.costBasis / t.shares, t.currency)}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
