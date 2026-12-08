import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../db/db';
import { DEFAULT_SETTINGS, getSettings } from '../db/repo';
import type { AppData, Price } from '../domain/types';

export interface AppDataView extends AppData {
  loaded: boolean;
  priceMap: Map<string, Price>;
}

export function useAppData(): AppDataView {
  const accounts = useLiveQuery(() => db.accounts.toArray(), []);
  const trades = useLiveQuery(() => db.trades.toArray(), []);
  const cashFlows = useLiveQuery(() => db.cashFlows.toArray(), []);
  const prices = useLiveQuery(() => db.prices.toArray(), []);
  const baselines = useLiveQuery(() => db.baselines.toArray(), []);
  const settings = useLiveQuery(() => getSettings(), []);

  return useMemo(
    () => ({
      accounts: [...(accounts ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      trades: trades ?? [],
      cashFlows: cashFlows ?? [],
      prices: prices ?? [],
      baselines: baselines ?? [],
      settings: settings ?? DEFAULT_SETTINGS,
      priceMap: new Map((prices ?? []).map((p) => [p.ticker, p])),
      loaded: [accounts, trades, cashFlows, prices, baselines, settings].every((x) => x !== undefined),
    }),
    [accounts, trades, cashFlows, prices, baselines, settings],
  );
}
