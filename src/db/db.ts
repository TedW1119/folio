import Dexie, { type EntityTable } from 'dexie';
import type { Account, CashFlow, Price, RoomBaseline, Trade } from '../domain/types';

export interface MetaRow { key: string; value: unknown }

export class FolioDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  trades!: EntityTable<Trade, 'id'>;
  cashFlows!: EntityTable<CashFlow, 'id'>;
  prices!: EntityTable<Price, 'ticker'>;
  baselines!: EntityTable<RoomBaseline, 'type'>;
  meta!: EntityTable<MetaRow, 'key'>;

  constructor(name = 'folio') {
    super(name);
    this.version(1).stores({
      accounts: 'id',
      trades: 'id, accountId, executedAt, ticker',
      cashFlows: 'id, accountId, date',
      prices: 'ticker',
      baselines: 'type',
      meta: 'key',
    });
  }
}

export const db = new FolioDB();
