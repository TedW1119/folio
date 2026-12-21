import type { RecurringDeposit } from './recurring';

/** DPSP = employer deferred profit sharing plan: tracked like any account, but never uses contribution room. */
export type AccountType = 'TFSA' | 'FHSA' | 'RRSP' | 'DPSP' | 'NONREG';
export type RegisteredType = 'TFSA' | 'FHSA' | 'RRSP';
export type Currency = 'CAD' | 'USD';

export const ACCOUNT_TYPES: AccountType[] = ['TFSA', 'FHSA', 'RRSP', 'DPSP', 'NONREG'];
export const REGISTERED_TYPES: RegisteredType[] = ['TFSA', 'FHSA', 'RRSP'];
export const CURRENCIES: Currency[] = ['CAD', 'USD'];
export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  TFSA: 'TFSA',
  FHSA: 'FHSA',
  RRSP: 'RRSP',
  DPSP: 'DPSP',
  NONREG: 'Non-registered',
};

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  createdAt: string; // ISO instant
  /** The broker account this one imports from, e.g. "ws:<account id>" or "qt:<account #>". */
  brokerRef?: string;
}

export interface Trade {
  id: string;
  accountId: string;
  side: 'BUY' | 'SELL';
  ticker: string; // uppercased
  currency: Currency;
  shares: number; // > 0, fractional allowed
  price: number; // per share, trade currency, >= 0
  fee: number; // trade currency, >= 0
  executedAt: string; // local "YYYY-MM-DDTHH:mm"
  note?: string;
}

export type CashFlowKind = 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER_IN' | 'TRANSFER_OUT';
export const CASH_FLOW_KINDS: CashFlowKind[] = ['DEPOSIT', 'WITHDRAWAL', 'TRANSFER_IN', 'TRANSFER_OUT'];
export const CASH_FLOW_LABEL: Record<CashFlowKind, string> = {
  DEPOSIT: 'Deposit',
  WITHDRAWAL: 'Withdrawal',
  TRANSFER_IN: 'Transfer in',
  TRANSFER_OUT: 'Transfer out',
};

export interface CashFlow {
  id: string;
  accountId: string;
  kind: CashFlowKind;
  amountCad: number; // > 0
  date: string; // local "YYYY-MM-DD"
  note?: string;
}

export interface Price {
  ticker: string;
  currency: Currency;
  price: number;
  updatedAt: string; // ISO instant
}

export interface RoomBaseline {
  type: RegisteredType;
  roomCad: number;
  asOf: string; // "YYYY-MM-DD"; room at the start of this day: activity on or after it counts
  fhsaLifetimeContributed?: number; // FHSA only: total contributed up to asOf
}

export interface Settings {
  usdCadRate: number; // CAD per 1 USD
  tfsaAnnualLimits: Record<number, number>;
  lastBackupAt?: string; // ISO instant
  lastAccountId?: string; // default account for new entries
  recurringDeposits?: RecurringDeposit[]; // added automatically when the app opens
}

export interface AppData {
  accounts: Account[];
  trades: Trade[];
  cashFlows: CashFlow[];
  prices: Price[];
  baselines: RoomBaseline[];
  settings: Settings;
}
