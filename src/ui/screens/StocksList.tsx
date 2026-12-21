import { useMemo } from 'react';
import { formatMoney, formatPercent, formatSignedMoney } from '../../domain/format';
import { summarizeStocks } from '../../domain/stocks';
import type { Trade } from '../../domain/types';
import { Empty } from '../components/Empty';

const tone = (v: number) => (v > 0.005 ? 'gain' : v < -0.005 ? 'loss' : 'muted');
// The currency badge beside the ticker says CAD or USD, so amounts in the row drop the "US" prefix to stay compact.
const plain = (n: number) => formatMoney(n);

/** Every stock you've traded, one line each: average buy, average sell, and the difference in % and dollars. */
export function StocksList({ trades }: { trades: Trade[] }) {
  const stocks = useMemo(() => summarizeStocks(trades), [trades]);
  if (stocks.length === 0) return <Empty title="No trades yet" body="Tap + to record your first trade." />;
  return (
    <div className="group">
      {stocks.map((s) => (
        <div key={s.key} className="row">
          <span className="row-main">
            <span className="row-title">{s.ticker}<span className="ccy">{s.currency}</span></span>
            <span className="row-sub num">Avg buy {plain(s.avgBuy)}</span>
            <span className="row-sub num">{s.avgSell === null ? 'Not sold yet' : `Avg sell ${plain(s.avgSell)}`}</span>
          </span>
          {s.gain !== null && s.changePct !== null && (
            <span className="row-trailing">
              <span className={`row-title num ${tone(s.gain)}`}>{formatPercent(s.changePct)}</span>
              <span className={`row-sub num ${tone(s.gain)}`}>{formatSignedMoney(s.gain)}</span>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
