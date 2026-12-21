import type { AccountType, CashFlow, Trade } from '../types';

export type Broker = 'Wealthsimple' | 'Questrade';

/** An account as the broker's export names it. `ref` is stored on the Folio account as `brokerRef`. */
export interface BrokerAccount {
  ref: string; // "ws:<account_id>" or "qt:<Account #>"
  broker: Broker;
  /** e.g. "Wealthsimple TFSA ending …K0" */
  label: string;
  type: AccountType;
}

export type ImportTrade = Omit<Trade, 'id' | 'accountId'> & { ref: string };
export type ImportFlow = Omit<CashFlow, 'id' | 'accountId'> & { ref: string };

/** What a broker file contains, before it is matched to Folio accounts and existing data. */
export interface BrokerParse {
  broker: Broker;
  accounts: BrokerAccount[];
  trades: ImportTrade[];
  flows: ImportFlow[];
  /** Rows Folio doesn't track (dividends, interest, fees, currency conversions, transfers between registered accounts). */
  untracked: number;
  untrackedKinds: string[];
}

export class BrokerFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BrokerFileError';
  }
}

/** Maps a broker's account type ("TFSA", "Individual TFSA", "Non-registered", "Individual margin") to Folio's. */
export function folioType(brokerType: string): AccountType {
  const t = brokerType.toUpperCase();
  if (t.includes('TFSA')) return 'TFSA';
  if (t.includes('FHSA')) return 'FHSA';
  if (t.includes('RRSP') || t.includes('RSP')) return 'RRSP';
  if (t.includes('DPSP')) return 'DPSP';
  return 'NONREG';
}

/** Python-style round half to even, so imports match records built by the original script. */
export function roundTo(n: number, dp: number): number {
  const f = 10 ** dp;
  const x = n * f;
  const r = Math.round(x);
  const isHalf = Math.abs(x - Math.trunc(x)) === 0.5;
  return (isHalf && r % 2 !== 0 ? r - 1 : r) / f;
}

export const num = (s: string | undefined): number => {
  const n = Number((s ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
