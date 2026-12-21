import { useMemo } from 'react';
import { formatMoney, formatShares } from '../../domain/format';
import { summarizeStocks } from '../../domain/stocks';
import type { Trade } from '../../domain/types';
import { Delta } from '../components/Delta';
import { Empty } from '../components/Empty';

/** Every stock you've traded, one line each: average buy, average sell, and how far apart they are. */
export function StocksList({ trades }: { trades: Trade[] }) {
  const stocks = useMemo(() => summarizeStocks(trades), [trades]);
  if (stocks.length === 0) return <Empty title="No trades yet" body="Tap + to record your first trade." />;
  return (
    <div className="group">
      {stocks.map((s) => (
        <div key={s.key} className="row">
          <span className="row-main">
            <span className="row-title">{s.ticker}<span className="ccy">{s.currency}</span></span>
            <span className="row-sub num">
              {s.avgSell === null
                ? `Avg buy ${formatMoney(s.avgBuy, s.currency)}, not sold yet`
                : `Avg buy ${formatMoney(s.avgBuy, s.currency)}, avg sell ${formatMoney(s.avgSell, s.currency)}`}
            </span>
          </span>
          <span className="row-trailing">
            {s.gain === null ? <span className="row-sub">Holding</span> : <Delta amount={s.gain} pct={s.changePct} currency={s.currency} />}
            <span className="row-sub num">
              {formatShares(s.sharesBought)} bought{s.sharesSold > 0 ? `, ${formatShares(s.sharesSold)} sold` : ''}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
