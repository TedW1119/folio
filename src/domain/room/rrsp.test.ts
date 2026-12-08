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
});
