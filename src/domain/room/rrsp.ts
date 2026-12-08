import type { CashFlow, RoomBaseline } from '../types';
import { countedFlows, sumKind } from './common';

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
  const depositsSinceAsOf = sumKind(countedFlows(flows, baseline.asOf, today), 'DEPOSIT');
  const remaining = baseline.roomCad - depositsSinceAsOf;
  const status: RrspStatus = remaining >= 0 ? 'OK' : remaining >= -RRSP_BUFFER ? 'USING_BUFFER' : 'OVER';
  return { remaining, depositsSinceAsOf, status, overBy: status === 'OVER' ? -remaining - RRSP_BUFFER : 0 };
}
