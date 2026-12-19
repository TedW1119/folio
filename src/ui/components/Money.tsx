import { formatMoney } from '../../domain/format';
import type { Currency } from '../../domain/types';

/** Splits a formatted amount ("US$48,210.55", "-$3.10") into its whole part and ".55". */
export function splitMoney(formatted: string): { whole: string; cents: string } {
  const i = formatted.lastIndexOf('.');
  return i < 0 ? { whole: formatted, cents: '' } : { whole: formatted.slice(0, i), cents: formatted.slice(i) };
}

/**
 * A display figure in the serif face: dollars large, cents smaller and raised.
 * Screen readers (and text queries) get the full amount from a visually hidden copy; the split parts are hidden from them.
 */
export function Money({ amount, currency = 'CAD', className = '' }: { amount: number; currency?: Currency; className?: string }) {
  const full = formatMoney(amount, currency);
  const { whole, cents } = splitMoney(full);
  return (
    <span className={`money ${className}`.trim()}>
      <span className="visually-hidden">{full}</span>
      <span aria-hidden="true">
        {whole.replace(/^-/, '−')}
        {cents && <span className="money-cents">{cents}</span>}
      </span>
    </span>
  );
}
