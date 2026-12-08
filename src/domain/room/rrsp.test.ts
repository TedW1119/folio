import { describe, expect, it } from 'vitest';
import { makeFlow } from '../../test/fixtures';
import type { RoomBaseline } from '../types';
import { nonRegTotals } from './nonreg';
import { rrspRoom } from './rrsp';

const base: RoomBaseline = { type: 'RRSP', roomCad: 10000, asOf: '2026-03-02' };
const dep = (amountCad: number) => makeFlow({ amountCad, date: '2026-05-01' });

describe('rrspRoom', () => {
  it('is OK while room remains', () => {
    const r = rrspRoom(base, [dep(9000)], '2026-12-08');
    expect(r).toEqual({ remaining: 1000, depositsSinceAsOf: 9000, status: 'OK', overBy: 0 });
  });
  it('uses the $2,000 buffer before being over', () => {
    expect(rrspRoom(base, [dep(11500)], '2026-12-08').status).toBe('USING_BUFFER');
    const over = rrspRoom(base, [dep(12500)], '2026-12-08');
    expect(over.status).toBe('OVER');
    expect(over.overBy).toBe(500);
  });
  it('does not restore room for withdrawals', () => {
    const r = rrspRoom(base, [dep(5000), makeFlow({ kind: 'WITHDRAWAL', amountCad: 5000, date: '2026-06-01' })], '2026-12-08');
    expect(r.remaining).toBe(5000);
  });
  it('rounds to cents before choosing a status', () => {
    const flows = [0.1, 0.2].map((amountCad) => dep(amountCad));
    const r = rrspRoom({ ...base, roomCad: 0.3 }, flows, '2026-12-08');
    expect(r).toEqual({ remaining: 0, depositsSinceAsOf: 0.3, status: 'OK', overBy: 0 });
    const edge = rrspRoom({ ...base, roomCad: 0.3 }, [...flows, dep(2000)], '2026-12-08');
    expect(edge.status).toBe('USING_BUFFER');
    expect(edge.remaining).toBe(-2000);
  });
});

describe('nonRegTotals', () => {
  it('sums deposits and withdrawals, ignoring transfers', () => {
    const t = nonRegTotals([
      makeFlow({ amountCad: 1000 }),
      makeFlow({ kind: 'WITHDRAWAL', amountCad: 300 }),
      makeFlow({ kind: 'TRANSFER_IN', amountCad: 5000 }),
    ]);
    expect(t).toEqual({ deposited: 1000, withdrawn: 300, net: 700 });
  });
  it('rounds totals to cents', () => {
    const t = nonRegTotals([makeFlow({ amountCad: 0.1 }), makeFlow({ amountCad: 0.2 }), makeFlow({ kind: 'WITHDRAWAL', amountCad: 0.3 })]);
    expect(t).toEqual({ deposited: 0.3, withdrawn: 0.3, net: 0 });
  });
});
