import { yearOf } from '../dates';
import type { CashFlow, RoomBaseline } from '../types';
import { countedFlows, roundCents, sumKind } from './common';

export const FHSA_ANNUAL = 8000;
export const FHSA_CARRY_MAX = 8000;
export const FHSA_LIFETIME = 40000;

export interface FhsaRoom {
  remaining: number;
  depositsThisYear: number;
  lifetimeContributed: number;
  lifetimeRemaining: number;
}

/** `flows` must already be limited to FHSA accounts. Assumes the account stays open. */
export function fhsaRoom(baseline: RoomBaseline, flows: CashFlow[], today: string): FhsaRoom {
  const counted = countedFlows(flows, baseline.asOf, today);
  const thisYear = yearOf(today);
  let lifetime = baseline.fhsaLifetimeContributed ?? 0;
  // The lifetime cap is not floored at 0: an over-contribution past $40,000 stays negative.
  let available = Math.min(baseline.roomCad, FHSA_LIFETIME - lifetime);
  for (let y = yearOf(baseline.asOf); y < thisYear; y++) {
    const deposited = sumKind(counted, 'DEPOSIT', y);
    lifetime += deposited;
    // Negative carry = over-contribution, absorbed by next year's new room.
    const carry = Math.min(available - deposited, FHSA_CARRY_MAX);
    available = Math.min(FHSA_ANNUAL + carry, FHSA_LIFETIME - lifetime);
  }
  const depositsThisYear = sumKind(counted, 'DEPOSIT', thisYear);
  lifetime += depositsThisYear;
  return {
    remaining: roundCents(available - depositsThisYear),
    depositsThisYear: roundCents(depositsThisYear),
    lifetimeContributed: roundCents(lifetime),
    lifetimeRemaining: roundCents(FHSA_LIFETIME - lifetime),
  };
}
