import { useMemo, useState, type FormEvent } from 'react';
import { deleteTrade, saveTrade, setPrice, updateSettings } from '../../db/repo';
import { nowLocalDateTime } from '../../domain/dates';
import { formatMoney } from '../../domain/format';
import { newId } from '../../domain/id';
import type { Trade } from '../../domain/types';
import {
  draftToTrade, normalizeTicker, parseAmount, tradeToDraft, validateTrade, type TradeDraft,
} from '../../domain/validation';
import { Field } from '../components/Form';
import { SegmentedControl } from '../components/SegmentedControl';
import { safeWrite, useErrorBanner, useRun } from '../components/ErrorBanner';
import { useToast } from '../components/Toast';
import type { AppDataView } from '../useAppData';
import { defaultAccountId } from './defaults';

interface Props {
  trade?: Trade;
  data: AppDataView;
  onDirtyChange: (dirty: boolean) => void;
  onDone: () => void;
}

export function TradeForm({ trade, data, onDirtyChange, onDone }: Props) {
  const toast = useToast();
  const { report } = useErrorBanner();
  const { run, busy: saving } = useRun();
  const [initial] = useState<TradeDraft>(() =>
    trade
      ? tradeToDraft(trade)
      : {
          accountId: defaultAccountId(data), side: 'BUY', ticker: '', currency: 'CAD',
          shares: '', price: '', fee: '', executedAt: nowLocalDateTime(), note: '',
        },
  );
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const knownTickers = useMemo(() => [...new Set(data.trades.map((t) => t.ticker))].sort(), [data.trades]);

  const accountIds = data.accounts.map((a) => a.id);
  const errors = submitted ? validateTrade(draft, { trades: data.trades, accountIds, editingId: trade?.id }) : {};

  function update<K extends keyof TradeDraft>(key: K, value: TradeDraft[K]) {
    const next = { ...draft, [key]: value };
    if (key === 'ticker') {
      const match = data.trades.find((t) => t.ticker === normalizeTicker(String(value)));
      if (match) next.currency = match.currency;
    }
    setDraft(next);
    onDirtyChange(JSON.stringify(next) !== JSON.stringify(initial));
  }

  const shares = parseAmount(draft.shares) ?? 0;
  const price = parseAmount(draft.price) ?? 0;
  const fee = parseAmount(draft.fee) ?? 0;
  const total = draft.side === 'BUY' ? shares * price + fee : shares * price - fee;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    const errs = validateTrade(draft, { trades: data.trades, accountIds, editingId: trade?.id });
    if (Object.keys(errs).length > 0) return;
    const saved = draftToTrade(draft, trade?.id ?? newId());
    const ok = await run(async () => {
      await saveTrade(saved);
      if (!data.priceMap.has(saved.ticker)) await setPrice(saved.ticker, saved.currency, saved.price);
      await updateSettings({ lastAccountId: saved.accountId });
    });
    if (ok) onDone();
  }

  async function remove() {
    if (!trade) return;
    if (!(await run(() => deleteTrade(trade.id)))) return;
    toast('Trade deleted', () => { void safeWrite(() => saveTrade(trade), report); });
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="sheet-section">
        <SegmentedControl label="Side" value={draft.side} onChange={(v) => update('side', v)}
          options={[{ value: 'BUY', label: 'Buy' }, { value: 'SELL', label: 'Sell' }]} />
      </div>
      <div className="group">
        <Field id="t-account" label="Account" error={errors.accountId}>
          <select id="t-account" value={draft.accountId} onChange={(e) => update('accountId', e.target.value)} aria-invalid={!!errors.accountId}>
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        <Field id="t-ticker" label="Ticker" error={errors.ticker}>
          <input id="t-ticker" value={draft.ticker} onChange={(e) => update('ticker', e.target.value)} placeholder="VFV.TO"
            autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" list="known-tickers"
            aria-invalid={!!errors.ticker} />
        </Field>
        <Field id="t-currency" label="Currency">
          <select id="t-currency" value={draft.currency} onChange={(e) => update('currency', e.target.value as TradeDraft['currency'])}>
            <option value="CAD">CAD</option>
            <option value="USD">USD</option>
          </select>
        </Field>
        <Field id="t-shares" label="Shares" error={errors.shares}>
          <input id="t-shares" inputMode="decimal" value={draft.shares} onChange={(e) => update('shares', e.target.value)} placeholder="0" aria-invalid={!!errors.shares} />
        </Field>
        <Field id="t-price" label="Price" error={errors.price}>
          <input id="t-price" inputMode="decimal" value={draft.price} onChange={(e) => update('price', e.target.value)} placeholder="0.00" aria-invalid={!!errors.price} />
        </Field>
        <Field id="t-fee" label="Fee" error={errors.fee}>
          <input id="t-fee" inputMode="decimal" value={draft.fee} onChange={(e) => update('fee', e.target.value)} placeholder="0.00" aria-invalid={!!errors.fee} />
        </Field>
        <Field id="t-date" label="Date & Time" error={errors.executedAt}>
          <input id="t-date" type="datetime-local" value={draft.executedAt} onChange={(e) => update('executedAt', e.target.value)} aria-invalid={!!errors.executedAt} />
        </Field>
        <Field id="t-note" label="Note">
          <input id="t-note" value={draft.note} onChange={(e) => update('note', e.target.value)} placeholder="Optional" />
        </Field>
      </div>
      <datalist id="known-tickers">{knownTickers.map((t) => <option key={t} value={t} />)}</datalist>
      <p className="section-footer num">{draft.side === 'BUY' ? 'Total cost' : 'Net proceeds'}: {formatMoney(total, draft.currency)}</p>
      <div className="stack">
        <button type="submit" className="btn btn-primary" disabled={saving}>Save Trade</button>
        {trade && <button type="button" className="btn btn-destructive" disabled={saving} onClick={() => void remove()}>Delete Trade</button>}
      </div>
    </form>
  );
}
