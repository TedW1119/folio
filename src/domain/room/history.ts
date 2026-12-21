import type { RoomBaseline } from '../types';
import { FHSA_ANNUAL } from './fhsa';

/** TFSAs began in 2009; no room exists before then. */
export const TFSA_FIRST_YEAR = 2009;

/**
 * TFSA room starts on Jan 1 of the year you turned 18 (or became a resident, if later) with that
 * year's full limit. Every later year's limit is added by tfsaRoom, so the user only logs activity.
 */
export function tfsaFromHistory(yearEligible: number, limits: Record<number, number>): RoomBaseline {
  const year = Math.max(TFSA_FIRST_YEAR, yearEligible);
  return { type: 'TFSA', roomCad: limits[year] ?? 0, asOf: `${year}-01-01` };
}

/** FHSA room starts the day the first FHSA is opened: one year's room, nothing contributed yet. */
export function fhsaFromHistory(openedOn: string): RoomBaseline {
  return { type: 'FHSA', roomCad: FHSA_ANNUAL, asOf: openedOn, fhsaLifetimeContributed: 0 };
}

/** If a saved baseline matches what the full-history setup produces, return its inputs; else null. */
export function historyMode(
  b: RoomBaseline, limits: Record<number, number>,
): { year: number } | { opened: string } | null {
  if (b.type === 'TFSA') {
    const year = Number(b.asOf.slice(0, 4));
    const matches = b.asOf.endsWith('-01-01') && year >= TFSA_FIRST_YEAR && limits[year] === b.roomCad;
    return matches ? { year } : null;
  }
  if (b.type === 'FHSA') {
    return b.roomCad === FHSA_ANNUAL && (b.fhsaLifetimeContributed ?? 0) === 0 ? { opened: b.asOf } : null;
  }
  return null;
}
