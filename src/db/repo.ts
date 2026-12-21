import { newId } from '../domain/id';
import { dueDeposits, recurringFlows, type RecurringDeposit } from '../domain/recurring';
import { TFSA_ANNUAL_LIMITS } from '../domain/tfsaLimits';
import type { Account, AccountType, AppData, CashFlow, Currency, RoomBaseline, Settings, Trade } from '../domain/types';
import { db } from './db';

export const DEFAULT_SETTINGS: Settings = { usdCadRate: 1.38, tfsaAnnualLimits: { ...TFSA_ANNUAL_LIMITS } };

export async function getSettings(): Promise<Settings> {
  const stored = (await db.meta.get('settings'))?.value as Partial<Settings> | undefined;
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    tfsaAnnualLimits: { ...DEFAULT_SETTINGS.tfsaAnnualLimits, ...(stored?.tfsaAnnualLimits ?? {}) },
  };
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  // One transaction, so two concurrent updates can't read the same snapshot and drop each other's change.
  await db.transaction('rw', db.meta, async () => {
    const current = await getSettings();
    await db.meta.put({ key: 'settings', value: { ...current, ...patch } });
  });
}

export async function addAccount(name: string, type: AccountType): Promise<Account> {
  const account: Account = { id: newId(), name: name.trim(), type, createdAt: new Date().toISOString() };
  await db.accounts.add(account);
  return account;
}

export async function renameAccount(id: string, name: string): Promise<void> {
  await db.accounts.update(id, { name: name.trim() });
}

export class AccountHasActivityError extends Error {
  constructor() {
    super('This account has activity or a repeating deposit. Delete its trades, cash flows and repeating deposits first.');
    this.name = 'AccountHasActivityError';
  }
}

export async function deleteAccount(id: string): Promise<void> {
  await db.transaction('rw', [db.accounts, db.trades, db.cashFlows, db.meta], async () => {
    const [trades, flows, settings] = await Promise.all([
      db.trades.where('accountId').equals(id).count(),
      db.cashFlows.where('accountId').equals(id).count(),
      getSettings(),
    ]);
    const rules = (settings.recurringDeposits ?? []).filter((r) => r.accountId === id).length;
    if (trades + flows + rules > 0) throw new AccountHasActivityError();
    await db.accounts.delete(id);
  });
}

/** Adds or replaces a repeating deposit rule (matched by id). */
export async function saveRecurringDeposit(rule: RecurringDeposit): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const current = (await getSettings()).recurringDeposits ?? [];
    const next = current.some((r) => r.id === rule.id) ? current.map((r) => (r.id === rule.id ? rule : r)) : [...current, rule];
    await updateSettings({ recurringDeposits: next });
  });
}

/** Removes a rule. Deposits it already added stay in Activity. */
export async function deleteRecurringDeposit(id: string): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const current = (await getSettings()).recurringDeposits ?? [];
    await updateSettings({ recurringDeposits: current.filter((r) => r.id !== id) });
  });
}

/**
 * Adds every repeating deposit that has come due through `today` and advances each rule's next date,
 * in one transaction. Ids are deterministic and nextDate only moves forward, so running it twice (or
 * concurrently) adds nothing new, and a generated deposit the user deleted is not re-added.
 * Rules whose account no longer exists are skipped. Returns how many deposits were added.
 */
export async function applyRecurringDeposits(today: string): Promise<number> {
  return db.transaction('rw', [db.meta, db.cashFlows, db.accounts], async () => {
    const settings = await getSettings();
    const rules = settings.recurringDeposits ?? [];
    let added = 0;
    const next: RecurringDeposit[] = [];
    for (const rule of rules) {
      const { dates, nextDate } = dueDeposits(rule, today);
      if (dates.length === 0 || !(await db.accounts.get(rule.accountId))) {
        next.push(rule);
        continue;
      }
      const flows = recurringFlows(rule, dates);
      const existing = await db.cashFlows.bulkGet(flows.map((f) => f.id));
      const fresh = flows.filter((_, i) => existing[i] === undefined);
      await db.cashFlows.bulkPut(fresh);
      added += fresh.length;
      next.push({ ...rule, nextDate });
    }
    if (next.some((r, i) => r !== rules[i])) await updateSettings({ recurringDeposits: next });
    return added;
  });
}

export const saveTrade = (t: Trade) => db.trades.put(t);
export const deleteTrade = (id: string) => db.trades.delete(id);
export const saveCashFlow = (c: CashFlow) => db.cashFlows.put(c);
export const deleteCashFlow = (id: string) => db.cashFlows.delete(id);
export const saveBaseline = (b: RoomBaseline) => db.baselines.put(b);

export interface BrokerImportWrite {
  /** Accounts to create (already carrying their brokerRef). */
  newAccounts: Account[];
  /** Existing accounts to link to a broker account, so the next import maps them automatically. */
  links: { accountId: string; brokerRef: string }[];
  trades: Trade[];
  cashFlows: CashFlow[];
}

/**
 * Writes a reviewed broker import in one transaction: new accounts, broker links, trades and cash flows
 * (ids that already exist are left alone), and a starting price for any new ticker from its latest imported trade.
 * Returns how many trades and cash flows were added.
 */
export async function applyBrokerImport(w: BrokerImportWrite, now: Date = new Date()): Promise<number> {
  return db.transaction('rw', [db.accounts, db.trades, db.cashFlows, db.prices], async () => {
    const refs = new Set([...w.newAccounts.map((a) => a.brokerRef), ...w.links.map((l) => l.brokerRef)]);
    // A broker account links to one Folio account: unlink any other account that had the same ref.
    for (const a of await db.accounts.toArray()) {
      if (a.brokerRef && refs.has(a.brokerRef) && !w.links.some((l) => l.accountId === a.id && l.brokerRef === a.brokerRef)) {
        await db.accounts.update(a.id, { brokerRef: undefined });
      }
    }
    await db.accounts.bulkAdd(w.newAccounts);
    for (const l of w.links) await db.accounts.update(l.accountId, { brokerRef: l.brokerRef });

    const haveTrades = await db.trades.bulkGet(w.trades.map((t) => t.id));
    const trades = w.trades.filter((_, i) => !haveTrades[i]);
    const haveFlows = await db.cashFlows.bulkGet(w.cashFlows.map((f) => f.id));
    const flows = w.cashFlows.filter((_, i) => !haveFlows[i]);
    await db.trades.bulkAdd(trades);
    await db.cashFlows.bulkAdd(flows);

    const latest = new Map<string, Trade>();
    for (const t of [...trades].sort((a, b) => a.executedAt.localeCompare(b.executedAt))) if (t.price > 0) latest.set(t.ticker, t);
    const priced = await db.prices.bulkGet([...latest.keys()]);
    const missing = [...latest.values()].filter((_, i) => !priced[i]);
    await db.prices.bulkPut(missing.map((t) => ({ ticker: t.ticker, currency: t.currency, price: t.price, updatedAt: now.toISOString() })));
    return trades.length + flows.length;
  });
}

export async function setPrice(ticker: string, currency: Currency, price: number, now: Date = new Date()): Promise<void> {
  await db.prices.put({ ticker, currency, price, updatedAt: now.toISOString() });
}

export async function exportAll(): Promise<AppData> {
  const [accounts, trades, cashFlows, prices, baselines, settings] = await Promise.all([
    db.accounts.toArray(), db.trades.toArray(), db.cashFlows.toArray(),
    db.prices.toArray(), db.baselines.toArray(), getSettings(),
  ]);
  return { accounts, trades, cashFlows, prices, baselines, settings };
}

const ALL_TABLES = () => [db.accounts, db.trades, db.cashFlows, db.prices, db.baselines, db.meta];
const PRE_IMPORT_KEY = 'preImport';

export interface PreImportSnapshot { savedAt: string; data: AppData }

/** Replaces all data. Keeps the pre-import snapshot so an import can still be undone. */
export async function replaceAll(data: AppData): Promise<void> {
  await db.transaction('rw', ALL_TABLES(), async () => {
    await Promise.all([
      db.accounts.clear(), db.trades.clear(), db.cashFlows.clear(),
      db.prices.clear(), db.baselines.clear(), db.meta.where('key').notEqual(PRE_IMPORT_KEY).delete(),
    ]);
    await db.accounts.bulkAdd(data.accounts);
    await db.trades.bulkAdd(data.trades);
    await db.cashFlows.bulkAdd(data.cashFlows);
    await db.prices.bulkAdd(data.prices);
    await db.baselines.bulkAdd(data.baselines);
    await db.meta.put({ key: 'settings', value: data.settings });
  });
}

/** Imports a backup, first saving what's on the device so the import can be reverted. */
export async function importReplacing(data: AppData, now: Date = new Date()): Promise<void> {
  await db.transaction('rw', ALL_TABLES(), async () => {
    const snapshot: PreImportSnapshot = { savedAt: now.toISOString(), data: await exportAll() };
    await db.meta.put({ key: PRE_IMPORT_KEY, value: snapshot });
    await replaceAll(data);
  });
}

export async function getPreImport(): Promise<PreImportSnapshot | undefined> {
  return (await db.meta.get(PRE_IMPORT_KEY))?.value as PreImportSnapshot | undefined;
}

/** Puts back the data saved by the last import, then forgets the snapshot. */
export async function restorePreImport(): Promise<void> {
  await db.transaction('rw', ALL_TABLES(), async () => {
    const snapshot = await getPreImport();
    if (!snapshot) throw new Error('There’s no previous data to restore.');
    await replaceAll(snapshot.data);
    await db.meta.delete(PRE_IMPORT_KEY);
  });
}

export async function markBackedUp(now: Date = new Date()): Promise<void> {
  await updateSettings({ lastBackupAt: now.toISOString() });
}

/** Asks Safari not to evict our storage. Safe to call repeatedly. */
export async function requestPersistence(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Not supported; nothing else to do.
  }
}
