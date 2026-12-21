import {
  ACCOUNT_TYPES, CASH_FLOW_KINDS, CURRENCIES,
  type Account, type AppData, type CashFlow, type Price, type RoomBaseline, type Settings, type Trade,
} from './types';
import { REPEAT_WEEKS } from './recurring';
import { DATE_RE, DATETIME_RE } from './validation';

export const BACKUP_VERSION = 1;
export const BACKUP_REMINDER_DAYS = 30;

export interface BackupFile extends AppData {
  app: 'folio';
  version: number;
  exportedAt: string;
}

export function serializeBackup(data: AppData, now: Date = new Date()): string {
  const file: BackupFile = { app: 'folio', version: BACKUP_VERSION, exportedAt: now.toISOString(), ...data };
  return JSON.stringify(file, null, 2);
}

export type ParseResult = { ok: true; data: AppData; exportedAt: string } | { ok: false; error: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);
const isNonNeg = (v: unknown): v is number => isNum(v) && v >= 0;
const isDate = (v: unknown): boolean => isStr(v) && DATE_RE.test(v);
const isDateTime = (v: unknown): boolean => isStr(v) && DATETIME_RE.test(v);
const optStr = (v: unknown): boolean => v === undefined || isStr(v);
const isInstant = (v: unknown): boolean => isStr(v) && !Number.isNaN(new Date(v).getTime());

function validSettings(s: unknown): boolean {
  if (!isObj(s) || !isNum(s.usdCadRate) || s.usdCadRate <= 0) return false;
  const limits = s.tfsaAnnualLimits;
  if (!isObj(limits) || !Object.entries(limits).every(([k, v]) => /^\d{4}$/.test(k) && isNonNeg(v))) return false;
  return (s.lastBackupAt === undefined || isInstant(s.lastBackupAt)) && optStr(s.lastAccountId);
}

const hasDuplicates = (keys: unknown[]): boolean => new Set(keys).size !== keys.length;

/** Optional `settings.recurringDeposits`: valid rules with unique ids, each pointing at an account in the backup. */
function checkRecurring(value: unknown, accountIds: Set<string>): string | null {
  if (value === undefined) return null;
  const error = checkList(value, 'repeating deposits', (r) =>
    isStr(r.id) && isStr(r.accountId) && isNum(r.amountCad) && r.amountCad > 0 &&
    REPEAT_WEEKS.includes(r.everyWeeks as never) && isDate(r.nextDate) && optStr(r.note));
  if (error) return error;
  const rules = value as Obj[];
  if (hasDuplicates(rules.map((r) => r.id))) return 'The backup has duplicate repeating deposits.';
  if (rules.some((r) => !accountIds.has(r.accountId as string))) {
    return 'A repeating deposit refers to an account that isn’t in the backup.';
  }
  return null;
}

function checkList(value: unknown, name: string, guard: (v: Obj) => boolean): string | null {
  if (!Array.isArray(value)) return `The backup is missing its ${name} list.`;
  const bad = value.findIndex((v) => !isObj(v) || !guard(v));
  return bad === -1 ? null : `Item ${bad + 1} in ${name} is not valid.`;
}

export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file isn’t valid JSON. Choose a Folio backup file.' };
  }
  if (!isObj(raw) || raw.app !== 'folio') return { ok: false, error: 'This file isn’t a Folio backup.' };
  if (raw.version !== BACKUP_VERSION) {
    return { ok: false, error: `This backup uses version ${String(raw.version)}, but this app reads version ${BACKUP_VERSION}.` };
  }
  const listError = [
    checkList(raw.accounts, 'accounts', (a) =>
      isStr(a.id) && isStr(a.name) && oneOf(ACCOUNT_TYPES, a.type) && isStr(a.createdAt) && optStr(a.brokerRef)),
    checkList(raw.trades, 'trades', (t) =>
      isStr(t.id) && isStr(t.accountId) && (t.side === 'BUY' || t.side === 'SELL') && isStr(t.ticker) &&
      oneOf(CURRENCIES, t.currency) && isNum(t.shares) && t.shares > 0 && isNonNeg(t.price) &&
      isNonNeg(t.fee) && isDateTime(t.executedAt) && optStr(t.note)),
    checkList(raw.cashFlows, 'cash flows', (c) =>
      isStr(c.id) && isStr(c.accountId) && oneOf(CASH_FLOW_KINDS, c.kind) && isNum(c.amountCad) && c.amountCad > 0 &&
      isDate(c.date) && optStr(c.note)),
    checkList(raw.prices, 'prices', (p) => isStr(p.ticker) && oneOf(CURRENCIES, p.currency) && isNonNeg(p.price) && isStr(p.updatedAt)),
    checkList(raw.baselines, 'room baselines', (b) =>
      (b.type === 'TFSA' || b.type === 'FHSA' || b.type === 'RRSP') && isNum(b.roomCad) && isDate(b.asOf) &&
      (b.fhsaLifetimeContributed === undefined || isNonNeg(b.fhsaLifetimeContributed))),
  ].find((e) => e !== null);
  if (listError) return { ok: false, error: listError };

  const lists = raw as Record<'accounts' | 'trades' | 'cashFlows' | 'prices' | 'baselines', Obj[]>;
  const duplicate = ([
    ['accounts', lists.accounts.map((a) => a.id)],
    ['broker links', lists.accounts.map((a) => a.brokerRef).filter((r) => r !== undefined)],
    ['trades', lists.trades.map((t) => t.id)],
    ['cash flows', lists.cashFlows.map((c) => c.id)],
    ['prices', lists.prices.map((p) => p.ticker)],
    ['room baselines', lists.baselines.map((b) => b.type)],
  ] as const).find(([, keys]) => hasDuplicates([...keys]));
  if (duplicate) return { ok: false, error: `The backup has duplicate ${duplicate[0]}.` };

  const s = raw.settings;
  if (!validSettings(s)) return { ok: false, error: 'The backup’s settings are not valid.' };

  const accounts = raw.accounts as Account[];
  const trades = raw.trades as Trade[];
  const cashFlows = raw.cashFlows as CashFlow[];
  const ids = new Set(accounts.map((a) => a.id));
  if ([...trades, ...cashFlows].some((x) => !ids.has(x.accountId))) {
    return { ok: false, error: 'Some activity refers to an account that isn’t in the backup.' };
  }
  const recurringError = checkRecurring((s as Obj).recurringDeposits, ids);
  if (recurringError) return { ok: false, error: recurringError };
  return {
    ok: true,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    data: {
      accounts, trades, cashFlows,
      prices: raw.prices as Price[],
      baselines: raw.baselines as RoomBaseline[],
      settings: s as unknown as Settings,
    },
  };
}

export function needsBackup(lastBackupAt: string | undefined, now: Date = new Date()): boolean {
  if (!lastBackupAt) return true;
  return now.getTime() - new Date(lastBackupAt).getTime() > BACKUP_REMINDER_DAYS * 86_400_000;
}
