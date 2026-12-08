import { yearOf } from '../dates';
import type { CashFlow } from '../types';

/** Deposits/withdrawals strictly after `asOf` and on or before `today`. Transfers never count. */
export function countedFlows(flows: CashFlow[], asOf: string, today: string): CashFlow[] {
  return flows.filter(
    (f) => (f.kind === 'DEPOSIT' || f.kind === 'WITHDRAWAL') && f.date > asOf && f.date <= today,
  );
}

export function sumKind(flows: CashFlow[], kind: 'DEPOSIT' | 'WITHDRAWAL', year?: number): number {
  return flows
    .filter((f) => f.kind === kind && (year === undefined || yearOf(f.date) === year))
    .reduce((s, f) => s + f.amountCad, 0);
}
