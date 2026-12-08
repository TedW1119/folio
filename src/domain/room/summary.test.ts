import { describe, expect, it } from 'vitest';
import { makeFlow } from '../../test/fixtures';
import { TFSA_ANNUAL_LIMITS } from '../tfsaLimits';
import type { Account, RoomBaseline } from '../types';
import { roomSummary } from './summary';

const acct = (id: string, type: Account['type']): Account => ({ id, name: id, type, createdAt: '2026-01-01T00:00:00Z' });

describe('roomSummary', () => {
  it('combines accounts of the same type and keeps types apart', () => {
    const accounts = [acct('t1', 'TFSA'), acct('t2', 'TFSA'), acct('r1', 'RRSP'), acct('n1', 'NONREG')];
    const flows = [
      makeFlow({ accountId: 't1', amountCad: 1000, date: '2026-02-01' }),
      makeFlow({ accountId: 't2', amountCad: 1000, date: '2026-03-01' }),
      makeFlow({ accountId: 'r1', amountCad: 4000, date: '2026-04-01' }),
      makeFlow({ accountId: 'n1', amountCad: 250, date: '2026-04-01' }),
    ];
    const baselines: RoomBaseline[] = [
      { type: 'TFSA', roomCad: 10000, asOf: '2026-01-01' },
      { type: 'RRSP', roomCad: 5000, asOf: '2026-01-01' },
    ];
    const s = roomSummary(accounts, flows, baselines, TFSA_ANNUAL_LIMITS, '2026-12-08');
    expect(s.TFSA?.remaining).toBe(8000);
    expect(s.RRSP?.remaining).toBe(1000);
    expect(s.FHSA).toBeNull();
    expect(s.NONREG.deposited).toBe(250);
  });
});
