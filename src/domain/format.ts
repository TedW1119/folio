import type { Currency } from './types';

const moneyFormats = new Map<Currency, Intl.NumberFormat>();
const sharesFormat = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 6 });
const MINUS = '−';

export function formatMoney(amount: number, currency: Currency = 'CAD'): string {
  let f = moneyFormats.get(currency);
  if (!f) {
    f = new Intl.NumberFormat('en-CA', { style: 'currency', currency });
    moneyFormats.set(currency, f);
  }
  return f.format(Math.abs(amount) < 0.005 ? 0 : amount);
}

export function formatSignedMoney(amount: number, currency: Currency = 'CAD'): string {
  if (Math.abs(amount) < 0.005) return formatMoney(0, currency);
  const s = formatMoney(Math.abs(amount), currency);
  return amount > 0 ? `+${s}` : `${MINUS}${s}`;
}

export function formatPercent(ratio: number): string {
  const v = ratio * 100;
  if (Math.abs(v) < 0.005) return '0.00%';
  const s = `${Math.abs(v).toFixed(2)}%`;
  return v > 0 ? `+${s}` : `${MINUS}${s}`;
}

export const formatShares = (n: number): string => sharesFormat.format(n);
