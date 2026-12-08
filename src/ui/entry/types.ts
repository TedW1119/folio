import type { CashFlow, Trade } from '../../domain/types';

export type EntryTarget = { kind: 'new' } | { kind: 'trade'; trade: Trade } | { kind: 'cash'; flow: CashFlow };
