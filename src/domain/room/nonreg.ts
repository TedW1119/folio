import type { CashFlow } from '../types';
import { sumKind } from './common';

export interface NonRegTotals { deposited: number; withdrawn: number; net: number }

/** `flows` must already be limited to non-registered accounts. */
export function nonRegTotals(flows: CashFlow[]): NonRegTotals {
  const deposited = sumKind(flows, 'DEPOSIT');
  const withdrawn = sumKind(flows, 'WITHDRAWAL');
  return { deposited, withdrawn, net: deposited - withdrawn };
}
