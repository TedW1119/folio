import { todayIso } from './dates';
import type { CashFlow } from './types';

export type RepeatWeeks = 1 | 2 | 4;
export const REPEAT_WEEKS: RepeatWeeks[] = [1, 2, 4];

/** A deposit Folio adds by itself on a fixed schedule (e.g. biweekly payroll contributions). */
export interface RecurringDeposit {
  id: string;
  accountId: string;
  amountCad: number;
  everyWeeks: RepeatWeeks;
  /** Local "YYYY-MM-DD": the next occurrence that has not been added yet. */
  nextDate: string;
  note?: string;
}

/** Safety bound: a rule never adds more than this many deposits in one go. */
export const MAX_OCCURRENCES = 200;
export const DEFAULT_RECURRING_NOTE = 'Repeating deposit';

/** Adds whole days to a local date with calendar math (no UTC conversion, so DST can't shift the day). */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return todayIso(new Date(y, m - 1, d + days));
}

/** Every occurrence from `nextDate` through `today` (inclusive), and the first date after `today`. */
export function dueDeposits(rule: RecurringDeposit, today: string): { dates: string[]; nextDate: string } {
  const dates: string[] = [];
  let date = rule.nextDate;
  while (date <= today && dates.length < MAX_OCCURRENCES) {
    dates.push(date);
    date = addDays(date, rule.everyWeeks * 7);
  }
  return { dates, nextDate: date };
}

/** Deterministic id, so applying the same occurrence twice overwrites instead of duplicating. */
export const recurringFlowId = (ruleId: string, date: string): string => `${ruleId}:${date}`;

export function recurringFlows(rule: RecurringDeposit, dates: string[]): CashFlow[] {
  return dates.map((date) => ({
    id: recurringFlowId(rule.id, date),
    accountId: rule.accountId,
    kind: 'DEPOSIT',
    amountCad: rule.amountCad,
    date,
    note: rule.note?.trim() ? rule.note.trim() : DEFAULT_RECURRING_NOTE,
  }));
}

export const repeatLabel = (weeks: RepeatWeeks): string => (weeks === 1 ? 'every week' : `every ${weeks} weeks`);
