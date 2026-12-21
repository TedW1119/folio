import { describe, expect, it } from 'vitest';
import { addDays, dueDeposits, MAX_OCCURRENCES, recurringFlows, type RecurringDeposit } from './recurring';

const rule = (p: Partial<RecurringDeposit> = {}): RecurringDeposit =>
  ({ id: 'r1', accountId: 'a1', amountCad: 131.31, everyWeeks: 2, nextDate: '2026-12-04', ...p });

describe('recurring deposits', () => {
  it('adds days with local calendar math, across months, years and DST changes', () => {
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08');
    expect(addDays('2028-02-22', 7)).toBe('2028-02-29');
    expect(addDays('2026-03-01', 14)).toBe('2026-03-15'); // spans the March DST change
    expect(addDays('2026-10-25', 14)).toBe('2026-11-08'); // spans the November DST change
  });

  it('lists every occurrence through today and advances past it', () => {
    expect(dueDeposits(rule(), '2026-12-21')).toEqual({ dates: ['2026-12-04', '2026-12-18'], nextDate: '2027-01-01' });
  });

  it('includes an occurrence that falls on today', () => {
    expect(dueDeposits(rule(), '2026-12-18').dates).toEqual(['2026-12-04', '2026-12-18']);
  });

  it('adds nothing before the next date', () => {
    expect(dueDeposits(rule({ nextDate: '2027-01-01' }), '2026-12-31')).toEqual({ dates: [], nextDate: '2027-01-01' });
  });

  it('steps by 1 and 4 weeks', () => {
    expect(dueDeposits(rule({ everyWeeks: 1 }), '2026-12-18').dates).toEqual(['2026-12-04', '2026-12-11', '2026-12-18']);
    expect(dueDeposits(rule({ everyWeeks: 4 }), '2027-01-01')).toEqual({ dates: ['2026-12-04', '2027-01-01'], nextDate: '2027-01-29' });
  });

  it('caps a long-overdue rule and keeps the rest for next time', () => {
    const { dates, nextDate } = dueDeposits(rule({ everyWeeks: 1, nextDate: '2000-01-01' }), '2026-12-21');
    expect(dates).toHaveLength(MAX_OCCURRENCES);
    expect(nextDate).toBe(addDays(dates[dates.length - 1], 7));
  });

  it('builds deposits with deterministic ids and a default note', () => {
    expect(recurringFlows(rule(), ['2026-12-04'])).toEqual([
      { id: 'r1:2026-12-04', accountId: 'a1', kind: 'DEPOSIT', amountCad: 131.31, date: '2026-12-04', note: 'Repeating deposit' },
    ]);
    expect(recurringFlows(rule({ note: ' Payroll ' }), ['2026-12-04'])[0].note).toBe('Payroll');
  });
});
