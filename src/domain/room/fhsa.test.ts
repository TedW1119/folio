import { describe, expect, it } from 'vitest';
import { makeFlow } from '../../test/fixtures';
import type { RoomBaseline } from '../types';
import { fhsaRoom } from './fhsa';

const base = (p: Partial<RoomBaseline> = {}): RoomBaseline => ({
  type: 'FHSA', roomCad: 8000, asOf: '2026-01-10', fhsaLifetimeContributed: 0, ...p,
});

describe('fhsaRoom', () => {
  it('subtracts deposits this year', () => {
    const r = fhsaRoom(base(), [makeFlow({ amountCad: 5000, date: '2026-02-01' })], '2026-12-08');
    expect(r.remaining).toBe(3000);
    expect(r.depositsThisYear).toBe(5000);
    expect(r.lifetimeContributed).toBe(5000);
    expect(r.lifetimeRemaining).toBe(35000);
  });

  it('carries unused room into the next year', () => {
    const flows = [
      makeFlow({ amountCad: 5000, date: '2026-02-01' }),
      makeFlow({ amountCad: 1000, date: '2027-02-01' }),
    ];
    const r = fhsaRoom(base(), flows, '2027-03-01');
    expect(r.remaining).toBe(10000); // 8000 + 3000 carry - 1000
    expect(r.lifetimeContributed).toBe(6000);
  });

  it('caps carry-forward at $8,000', () => {
    const r = fhsaRoom(base({ roomCad: 16000 }), [], '2027-06-01');
    expect(r.remaining).toBe(16000);
  });

  it('caps room by the $40,000 lifetime limit', () => {
    const r = fhsaRoom(
      base({ fhsaLifetimeContributed: 30000 }),
      [makeFlow({ amountCad: 8000, date: '2026-03-01' })],
      '2027-06-01',
    );
    expect(r.remaining).toBe(2000);
    expect(r.lifetimeRemaining).toBe(2000);
  });

  it('absorbs an over-contribution from next year’s new room', () => {
    const flows = [makeFlow({ amountCad: 9000, date: '2026-03-01' })];
    expect(fhsaRoom(base(), flows, '2026-12-08').remaining).toBe(-1000);
    expect(fhsaRoom(base(), flows, '2027-06-01').remaining).toBe(7000);
  });

  it('never restores room for withdrawals', () => {
    const flows = [
      makeFlow({ amountCad: 8000, date: '2026-03-01' }),
      makeFlow({ kind: 'WITHDRAWAL', amountCad: 3000, date: '2026-04-01' }),
    ];
    expect(fhsaRoom(base(), flows, '2026-12-08').remaining).toBe(0);
  });
});
