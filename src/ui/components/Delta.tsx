import { formatPercent, formatSignedMoney } from '../../domain/format';
import type { Currency } from '../../domain/types';

const tone = (v: number) => (v > 0.005 ? 'gain' : v < -0.005 ? 'loss' : 'muted');
const glyph = (v: number) => (v > 0.005 ? '▲ ' : v < -0.005 ? '▼ ' : '');

/** Gain/loss with sign and ▲/▼ so meaning never depends on color alone. */
export function Delta({ amount, pct, currency = 'CAD' }: { amount: number; pct: number | null; currency?: Currency }) {
  const g = glyph(amount);
  return (
    <span className={`num ${tone(amount)}`}>
      {g && <span aria-hidden="true">{g}</span>}
      {formatSignedMoney(amount, currency)}
      {pct !== null && ` (${formatPercent(pct)})`}
    </span>
  );
}

export function PctDelta({ value }: { value: number }) {
  const g = glyph(value);
  return (
    <span className={`num ${tone(value)}`}>
      {g && <span aria-hidden="true">{g}</span>}
      {formatPercent(value)}
    </span>
  );
}
