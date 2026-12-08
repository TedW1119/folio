import { newId } from '../domain/id';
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
    super('This account has activity. Delete its trades and cash flows first.');
    this.name = 'AccountHasActivityError';
  }
}

export async function deleteAccount(id: string): Promise<void> {
  const [trades, flows] = await Promise.all([
    db.trades.where('accountId').equals(id).count(),
    db.cashFlows.where('accountId').equals(id).count(),
  ]);
  if (trades + flows > 0) throw new AccountHasActivityError();
  await db.accounts.delete(id);
}

export const saveTrade = (t: Trade) => db.trades.put(t);
export const deleteTrade = (id: string) => db.trades.delete(id);
export const saveCashFlow = (c: CashFlow) => db.cashFlows.put(c);
export const deleteCashFlow = (id: string) => db.cashFlows.delete(id);
export const saveBaseline = (b: RoomBaseline) => db.baselines.put(b);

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
