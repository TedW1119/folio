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

/** FHSAs became available in 2023. */
export const FHSA_FIRST_YEAR = 2023;

/** FHSA room is per calendar year: the year you open your first FHSA gets the full $8,000, whatever the date. */
export function fhsaFromHistory(openedYear: number): RoomBaseline {
  return { type: 'FHSA', roomCad: FHSA_ANNUAL, asOf: `${openedYear}-01-01`, fhsaLifetimeContributed: 0 };
}

/** If a saved baseline matches what the full-history setup produces, return its inputs; else null. */
export function historyMode(
  b: RoomBaseline, limits: Record<number, number>,
): { year: number } | { openedYear: number } | null {
  if (b.type === 'TFSA') {
    const year = Number(b.asOf.slice(0, 4));
    const matches = b.asOf.endsWith('-01-01') && year >= TFSA_FIRST_YEAR && limits[year] === b.roomCad;
    return matches ? { year } : null;
  }
  if (b.type === 'FHSA') {
    return b.roomCad === FHSA_ANNUAL && (b.fhsaLifetimeContributed ?? 0) === 0 ? { openedYear: Number(b.asOf.slice(0, 4)) } : null;
  }
  return null;
}
