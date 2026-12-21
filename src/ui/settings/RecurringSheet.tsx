import { useRef, useState, type FormEvent } from 'react';
import { deleteRecurringDeposit, saveRecurringDeposit } from '../../db/repo';
import { newId } from '../../domain/id';
import { REPEAT_WEEKS, repeatLabel, type RecurringDeposit, type RepeatWeeks } from '../../domain/recurring';
import type { Account } from '../../domain/types';
import { DATE_RE, parseAmount } from '../../domain/validation';
import { safeWrite, useErrorBanner, useRun } from '../components/ErrorBanner';
import { Field } from '../components/Form';
import { Sheet, type SheetHandle } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { useApplyRecurring } from '../recurringActions';

interface Props {
  rule?: RecurringDeposit;
  accounts: Account[];
  defaultAccountId: string;
  today: string;
  onClose: () => void;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function RecurringSheet({ rule, accounts, defaultAccountId, today, onClose }: Props) {
  const sheet = useRef<SheetHandle>(null);
  const toast = useToast();
  const { report } = useErrorBanner();
  const { run, busy } = useRun();
  const applyRecurring = useApplyRecurring();
  const initial = {
    accountId: rule?.accountId ?? defaultAccountId,
    amount: rule ? String(rule.amountCad) : '',
    everyWeeks: String(rule?.everyWeeks ?? 2),
    nextDate: rule?.nextDate ?? today,
    note: rule?.note ?? '',
  };
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<{ accountId?: string; amount?: string; nextDate?: string }>({});
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const set = <K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) => setDraft({ ...draft, [key]: value });

  async function save(e: FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    const amount = parseAmount(draft.amount);
    if (!accounts.some((a) => a.id === draft.accountId)) errs.accountId = 'Choose an account.';
    if (amount === null || amount <= 0) errs.amount = 'Enter an amount greater than 0.';
    if (!DATE_RE.test(draft.nextDate)) errs.nextDate = 'Choose a date.';
    setErrors(errs);
    if (Object.keys(errs).length > 0 || amount === null) return;
    const saved: RecurringDeposit = {
      id: rule?.id ?? newId(),
      accountId: draft.accountId,
      amountCad: Math.round(amount * 100) / 100,
      everyWeeks: Number(draft.everyWeeks) as RepeatWeeks,
      nextDate: draft.nextDate,
      ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
    };
    if (!(await run(() => saveRecurringDeposit(saved)))) return;
    sheet.current?.close();
    // A next date of today or earlier: add those deposits now rather than at the next launch.
    if (saved.nextDate <= today) await applyRecurring(today);
  }

  async function remove() {
    if (!rule) return;
    if (!(await run(() => deleteRecurringDeposit(rule.id)))) return;
    toast('Repeating deposit deleted', () => { void safeWrite(() => saveRecurringDeposit(rule), report); });
    sheet.current?.close();
  }

  return (
    <Sheet ref={sheet} title={rule ? 'Edit Repeating Deposit' : 'New Repeating Deposit'} onClose={onClose} dirty={dirty}>
      <form onSubmit={save} noValidate>
        <div className="group">
          <Field id="r-account" label="Account" error={errors.accountId}>
            <select id="r-account" value={draft.accountId} onChange={(e) => set('accountId', e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field id="r-amount" label="Amount (CAD)" error={errors.amount}>
            <input id="r-amount" inputMode="decimal" value={draft.amount} onChange={(e) => set('amount', e.target.value)}
              placeholder="0.00" aria-invalid={!!errors.amount} />
          </Field>
          <Field id="r-every" label="Every">
            <select id="r-every" value={draft.everyWeeks} onChange={(e) => set('everyWeeks', e.target.value)}>
              {REPEAT_WEEKS.map((w) => <option key={w} value={String(w)}>{capitalize(repeatLabel(w))}</option>)}
            </select>
          </Field>
          <Field id="r-next" label="Next deposit" error={errors.nextDate}>
            <input id="r-next" type="date" value={draft.nextDate} onChange={(e) => set('nextDate', e.target.value)}
              aria-invalid={!!errors.nextDate} />
          </Field>
          <Field id="r-note" label="Note">
            <input id="r-note" value={draft.note} onChange={(e) => set('note', e.target.value)} placeholder="Optional" />
          </Field>
        </div>
        <p className="section-footer">
          Folio adds it on each date, the next time you open the app. Already-added deposits stay in Activity, where you can
          edit or delete them.
        </p>
        <div className="stack">
          <button type="submit" className="btn btn-primary" disabled={busy}>Save Repeating Deposit</button>
          {rule && (
            <button type="button" className="btn btn-destructive" disabled={busy} onClick={() => void remove()}>Delete Repeating Deposit</button>
          )}
        </div>
      </form>
    </Sheet>
  );
}
