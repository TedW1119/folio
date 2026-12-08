import { describe, expect, it } from 'vitest';
import { makeFlow } from '../../test/fixtures';
import { TFSA_ANNUAL_LIMITS } from '../tfsaLimits';
import { fhsaRoom } from './fhsa';
import { rrspRoom } from './rrsp';
import { tfsaRoom } from './tfsa';

// Regression: the room baseline defaults its as-of date to today, and so does a new deposit.
// The baseline is the room at the START of its as-of day, so same-day deposits must count.
describe('deposits on the baseline as-of date', () => {
  const today = '2026-12-08';
  const deposit = [makeFlow({ amountCad: 1000, date: today })];

  it('reduce TFSA room', () => {
    expect(tfsaRoom({ type: 'TFSA', roomCad: 10000, asOf: today }, deposit, TFSA_ANNUAL_LIMITS, today).remaining).toBe(9000);
  });
  it('reduce FHSA room', () => {
    expect(fhsaRoom({ type: 'FHSA', roomCad: 8000, asOf: today, fhsaLifetimeContributed: 0 }, deposit, today).remaining).toBe(7000);
  });
  it('reduce RRSP room', () => {
    expect(rrspRoom({ type: 'RRSP', roomCad: 5000, asOf: today }, deposit, today).remaining).toBe(4000);
  });
});
