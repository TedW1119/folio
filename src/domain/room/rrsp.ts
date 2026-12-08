import type { CashFlow, RoomBaseline } from '../types';
import { countedFlows, roundCents, sumKind } from './common';

export const RRSP_BUFFER = 2000;
export type RrspStatus = 'OK' | 'USING_BUFFER' | 'OVER';

export interface RrspRoom {
  remaining: number;
  depositsSinceAsOf: number;
  status: RrspStatus;
  overBy: number; // amount beyond the $2,000 buffer
}

/** `flows` must already be limited to RRSP accounts. */
export function rrspRoom(baseline: RoomBaseline, flows: CashFlow[], today: string): RrspRoom {
  const depositsSinceAsOf = roundCents(sumKind(countedFlows(flows, baseline.asOf, today), 'DEPOSIT'));
  // Status is decided on the rounded value so float residue can't tip OK into USING_BUFFER/OVER.
  const remaining = roundCents(baseline.roomCad - depositsSinceAsOf);
  const status: RrspStatus = remaining >= 0 ? 'OK' : remaining >= -RRSP_BUFFER ? 'USING_BUFFER' : 'OVER';
  return { remaining, depositsSinceAsOf, status, overBy: status === 'OVER' ? roundCents(-remaining - RRSP_BUFFER) : 0 };
}
