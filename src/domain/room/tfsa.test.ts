import { describe, expect, it } from 'vitest';
import { makeFlow } from '../../test/fixtures';
import { TFSA_ANNUAL_LIMITS } from '../tfsaLimits';
import type { RoomBaseline } from '../types';
import { tfsaRoom } from './tfsa';

const base: RoomBaseline = { type: 'TFSA', roomCad: 10000, asOf: '2026-01-15' };
const limits = { ...TFSA_ANNUAL_LIMITS, 2027: 7000 };

describe('tfsaRoom', () => {
  it('subtracts deposits after the baseline date', () => {
    const r = tfsaRoom(base, [makeFlow({ amountCad: 3000, date: '2026-03-01' })], limits, '2026-12-08');
    expect(r.remaining).toBe(7000);
    expect(r.depositsThisYear).toBe(3000);
    expect(r.withdrawalsReturningNextYear).toBe(0);
    expect(r.missingLimitYears).toEqual([]);
  });

  it('restores withdrawals on Jan 1 of the next year and adds the new limit', () => {
    const flows = [makeFlow({ kind: 'WITHDRAWAL', amountCad: 2000, date: '2026-06-01' })];
    const now = tfsaRoom(base, flows, limits, '2026-12-08');
    expect(now.remaining).toBe(10000);
    expect(now.withdrawalsReturningNextYear).toBe(2000);
    const next = tfsaRoom(base, flows, limits, '2027-01-01');
    expect(next.remaining).toBe(19000);
    expect(next.withdrawalsReturningNextYear).toBe(0);
  });

  it('ignores flows before the baseline date and future-dated flows, but counts the as-of day itself', () => {
    const flows = [
      makeFlow({ amountCad: 500, date: '2026-01-10' }),
      makeFlow({ amountCad: 500, date: '2026-01-15' }),
      makeFlow({ amountCad: 500, date: '2026-12-31' }),
    ];
    expect(tfsaRoom(base, flows, limits, '2026-12-08').remaining).toBe(9500);
  });

  it('ignores transfers between institutions', () => {
    const flows = [
      makeFlow({ kind: 'TRANSFER_OUT', amountCad: 4000, date: '2026-05-01' }),
      makeFlow({ kind: 'TRANSFER_IN', amountCad: 4000, date: '2026-05-02' }),
    ];
    expect(tfsaRoom(base, flows, limits, '2027-02-01').remaining).toBe(17000);
  });

  it('reports years with no limit entered', () => {
    const r = tfsaRoom(base, [], TFSA_ANNUAL_LIMITS, '2028-01-02');
    expect(r.missingLimitYears).toEqual([2027, 2028]);
    expect(r.remaining).toBe(10000);
  });

  it('goes negative when over-contributed', () => {
    const r = tfsaRoom(base, [makeFlow({ amountCad: 12000, date: '2026-02-01' })], limits, '2026-12-08');
    expect(r.remaining).toBe(-2000);
  });

  it('rounds to cents so float residue never shows as over-contributed', () => {
    const flows = [0.1, 0.2].map((amountCad) => makeFlow({ amountCad, date: '2026-02-01' }));
    const r = tfsaRoom({ ...base, roomCad: 0.3 }, flows, limits, '2026-12-08');
    expect(r.remaining).toBe(0);
    expect(Object.is(r.remaining, -0)).toBe(false);
    expect(r.depositsThisYear).toBe(0.3);
  });
});
