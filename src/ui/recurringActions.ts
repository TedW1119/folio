import { useCallback } from 'react';
import { applyRecurringDeposits } from '../db/repo';
import { safeWrite, useErrorBanner } from './components/ErrorBanner';
import { useToast } from './components/Toast';

export const addedMessage = (n: number): string => `Added ${n} repeating deposit${n === 1 ? '' : 's'}`;

/** Adds repeating deposits that came due through `today`; toasts the count, and failures go to the error banner. */
export function useApplyRecurring(): (today: string) => Promise<void> {
  const toast = useToast();
  const { report } = useErrorBanner();
  return useCallback(async (today: string) => {
    let added = 0;
    const ok = await safeWrite(async () => { added = await applyRecurringDeposits(today); }, report);
    if (ok && added > 0) toast(addedMessage(added));
  }, [toast, report]);
}
