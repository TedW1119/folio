import type { CSSProperties } from 'react';
import type { AccountType } from '../domain/types';

/** Sets `--tint` to the account type's color (used by .chip, .room-card, .progress). */
export const tint = (type: AccountType): CSSProperties =>
  ({ '--tint': `var(--${type.toLowerCase()})` }) as CSSProperties;
