import { yearOf } from '../dates';
import type { CashFlow, RoomBaseline } from '../types';
import { countedFlows, roundCents, sumKind } from './common';

export interface TfsaRoom {
  remaining: number;
  depositsThisYear: number;
  withdrawalsReturningNextYear: number;
  missingLimitYears: number[];
}

/** `flows` must already be limited to TFSA accounts. */
export function tfsaRoom(
  baseline: RoomBaseline, flows: CashFlow[], limits: Record<number, number>, today: string,
): TfsaRoom {
  const counted = countedFlows(flows, baseline.asOf, today);
  const thisYear = yearOf(today);
  let remaining = baseline.roomCad;
  const missingLimitYears: number[] = [];
  for (let y = yearOf(baseline.asOf) + 1; y <= thisYear; y++) {
    const limit = limits[y];
    if (limit === undefined) missingLimitYears.push(y);
    else remaining += limit;
    remaining += sumKind(counted, 'WITHDRAWAL', y - 1);
  }
  remaining -= sumKind(counted, 'DEPOSIT');
  return {
    remaining: roundCents(remaining),
    depositsThisYear: roundCents(sumKind(counted, 'DEPOSIT', thisYear)),
    withdrawalsReturningNextYear: roundCents(sumKind(counted, 'WITHDRAWAL', thisYear)),
    missingLimitYears,
  };
}
