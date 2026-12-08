import { yearOf } from '../dates';
import type { CashFlow } from '../types';

/** Deposits/withdrawals on or after `asOf` (the baseline is room at the start of that day) and on or before `today`. Transfers never count. */
export function countedFlows(flows: CashFlow[], asOf: string, today: string): CashFlow[] {
  return flows.filter(
    (f) => (f.kind === 'DEPOSIT' || f.kind === 'WITHDRAWAL') && f.date >= asOf && f.date <= today,
  );
}

export function sumKind(flows: CashFlow[], kind: 'DEPOSIT' | 'WITHDRAWAL', year?: number): number {
  return flows
    .filter((f) => f.kind === kind && (year === undefined || yearOf(f.date) === year))
    .reduce((s, f) => s + f.amountCad, 0);
}

/** Rounds to cents so floating-point residue (e.g. 0.1 + 0.2 - 0.3) never reads as an over-contribution. */
export const roundCents = (x: number): number => Math.round(x * 100) / 100 || 0;
