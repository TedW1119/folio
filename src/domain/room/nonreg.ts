import type { CashFlow } from '../types';
import { roundCents, sumKind } from './common';

export interface NonRegTotals { deposited: number; withdrawn: number; net: number }

/** `flows` must already be limited to non-registered accounts. */
export function nonRegTotals(flows: CashFlow[]): NonRegTotals {
  const deposited = roundCents(sumKind(flows, 'DEPOSIT'));
  const withdrawn = roundCents(sumKind(flows, 'WITHDRAWAL'));
  return { deposited, withdrawn, net: roundCents(deposited - withdrawn) };
}
