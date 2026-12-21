import type { Account, AccountType, CashFlow, RoomBaseline } from '../types';
import { fhsaRoom, type FhsaRoom } from './fhsa';
import { nonRegTotals, type NonRegTotals } from './nonreg';
import { rrspRoom, type RrspRoom } from './rrsp';
import { tfsaRoom, type TfsaRoom } from './tfsa';

export interface RoomSummary {
  TFSA: TfsaRoom | null;
  FHSA: FhsaRoom | null;
  RRSP: RrspRoom | null;
  NONREG: NonRegTotals;
  DPSP: NonRegTotals; // employer contributions; no room of its own (they lower next year's RRSP room via the NOA)
}

export function flowsForType(accounts: Account[], flows: CashFlow[], type: AccountType): CashFlow[] {
  const ids = new Set(accounts.filter((a) => a.type === type).map((a) => a.id));
  return flows.filter((f) => ids.has(f.accountId));
}

export function roomSummary(
  accounts: Account[], flows: CashFlow[], baselines: RoomBaseline[], tfsaLimits: Record<number, number>, today: string,
): RoomSummary {
  const find = (type: RoomBaseline['type']) => baselines.find((b) => b.type === type);
  const tfsa = find('TFSA');
  const fhsa = find('FHSA');
  const rrsp = find('RRSP');
  return {
    TFSA: tfsa ? tfsaRoom(tfsa, flowsForType(accounts, flows, 'TFSA'), tfsaLimits, today) : null,
    FHSA: fhsa ? fhsaRoom(fhsa, flowsForType(accounts, flows, 'FHSA'), today) : null,
    RRSP: rrsp ? rrspRoom(rrsp, flowsForType(accounts, flows, 'RRSP'), today) : null,
    NONREG: nonRegTotals(flowsForType(accounts, flows, 'NONREG')),
    DPSP: nonRegTotals(flowsForType(accounts, flows, 'DPSP')),
  };
}
