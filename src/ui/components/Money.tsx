import { useEffect, useRef, useState } from 'react';
import { formatMoney } from '../../domain/format';
import type { Currency } from '../../domain/types';
import { motionReduced } from '../motion';

/** Splits a formatted amount ("US$48,210.55", "-$3.10") into its whole part and ".55". */
export function splitMoney(formatted: string): { whole: string; cents: string } {
  const i = formatted.lastIndexOf('.');
  return i < 0 ? { whole: formatted, cents: '' } : { whole: formatted.slice(0, i), cents: formatted.slice(i) };
}

const COUNT_MS = 700;
const easeOutCubic = (p: number) => 1 - (1 - p) ** 3;

/** Counts the displayed number from where it is now to `target` whenever `target` changes (first value: from 0). */
function useCountUp(target: number, enabled: boolean): number {
  const animate = enabled && !motionReduced();
  const [shown, setShown] = useState(animate ? 0 : target);
  const current = useRef(shown);
  useEffect(() => {
    if (!animate) {
      current.current = target;
      setShown(target);
      return;
    }
    const from = current.current;
    if (from === target) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / COUNT_MS);
      const v = p === 1 ? target : from + (target - from) * easeOutCubic(p);
      current.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, animate]);
  return animate ? shown : target;
}

/**
 * A display money figure: whole dollars large, cents smaller in graphite on the same baseline.
 * Screen readers (and text queries) get the final amount from a visually hidden copy, even while `countUp` animates the visible digits.
 */
export function Money({ amount, currency = 'CAD', className = '', countUp = false }: {
  amount: number; currency?: Currency; className?: string; countUp?: boolean;
}) {
  const full = formatMoney(amount, currency);
  const shown = useCountUp(amount, countUp);
  const { whole, cents } = splitMoney(formatMoney(shown, currency));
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
