import { formatPercent, formatSignedMoney } from '../../domain/format';
import type { Currency } from '../../domain/types';

const tone = (v: number) => (v > 0.005 ? 'gain' : v < -0.005 ? 'loss' : 'muted');

/** Gain/loss with an explicit + or − sign, so meaning never depends on color alone. */
export function Delta({ amount, pct, currency = 'CAD' }: { amount: number; pct: number | null; currency?: Currency }) {
  return (
    <span className={`num ${tone(amount)}`}>
      {formatSignedMoney(amount, currency)}
      {pct !== null && ` (${formatPercent(pct)})`}
    </span>
  );
}

export function PctDelta({ value }: { value: number }) {
  return <span className={`num ${tone(value)}`}>{formatPercent(value)}</span>;
}
