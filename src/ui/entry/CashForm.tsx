import { useState, type FormEvent } from 'react';
import { deleteCashFlow, saveCashFlow, updateSettings } from '../../db/repo';
import { todayIso } from '../../domain/dates';
import { newId } from '../../domain/id';
import { CASH_FLOW_KINDS, CASH_FLOW_LABEL, type CashFlow, type CashFlowKind } from '../../domain/types';
import { cashFlowToDraft, draftToCashFlow, validateCash, type CashDraft } from '../../domain/validation';
import { Field } from '../components/Form';
import { safeWrite, useErrorBanner, useRun } from '../components/ErrorBanner';
import { useToast } from '../components/Toast';
import type { AppDataView } from '../useAppData';
import { defaultAccountId } from './defaults';

const NOUN: Record<CashFlowKind, string> = {
  DEPOSIT: 'Deposit', WITHDRAWAL: 'Withdrawal', TRANSFER_IN: 'Transfer', TRANSFER_OUT: 'Transfer',
};

interface Props {
  flow?: CashFlow;
  data: AppDataView;
  onDirtyChange: (dirty: boolean) => void;
  onDone: () => void;
}

export function CashForm({ flow, data, onDirtyChange, onDone }: Props) {
  const toast = useToast();
  const { report } = useErrorBanner();
  const { run, busy: saving } = useRun();
  const [initial] = useState<CashDraft>(() =>
    flow ? cashFlowToDraft(flow) : { accountId: defaultAccountId(data), kind: 'DEPOSIT', amount: '', date: todayIso(), note: '' },
  );
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const accountIds = data.accounts.map((a) => a.id);
  const errors = submitted ? validateCash(draft, { accountIds }) : {};
  const isTransfer = draft.kind === 'TRANSFER_IN' || draft.kind === 'TRANSFER_OUT';

  function update<K extends keyof CashDraft>(key: K, value: CashDraft[K]) {
    const next = { ...draft, [key]: value };
    setDraft(next);
    onDirtyChange(JSON.stringify(next) !== JSON.stringify(initial));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(validateCash(draft, { accountIds })).length > 0) return;
    const saved = draftToCashFlow(draft, flow?.id ?? newId());
    const ok = await run(async () => {
      await saveCashFlow(saved);
      await updateSettings({ lastAccountId: saved.accountId });
    });
    if (ok) onDone();
  }

  async function remove() {
    if (!flow) return;
    if (!(await run(() => deleteCashFlow(flow.id)))) return;
    toast(`${NOUN[flow.kind]} deleted`, () => { void safeWrite(() => saveCashFlow(flow), report); });
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="group">
        <Field id="c-account" label="Account" error={errors.accountId}>
          <select id="c-account" value={draft.accountId} onChange={(e) => update('accountId', e.target.value)}>
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        <Field id="c-kind" label="Type">
          <select id="c-kind" value={draft.kind} onChange={(e) => update('kind', e.target.value as CashFlowKind)}>
            {CASH_FLOW_KINDS.map((k) => <option key={k} value={k}>{CASH_FLOW_LABEL[k]}</option>)}
          </select>
        </Field>
        <Field id="c-amount" label="Amount (CAD)" error={errors.amount}>
          <input id="c-amount" inputMode="decimal" value={draft.amount} onChange={(e) => update('amount', e.target.value)} placeholder="0.00" aria-invalid={!!errors.amount} />
        </Field>
        <Field id="c-date" label="Date" error={errors.date}>
          <input id="c-date" type="date" value={draft.date} onChange={(e) => update('date', e.target.value)} aria-invalid={!!errors.date} />
        </Field>
        <Field id="c-note" label="Note">
          <input id="c-note" value={draft.note} onChange={(e) => update('note', e.target.value)} placeholder="Optional" />
        </Field>
      </div>
      <p className="section-footer">
        {isTransfer
          ? 'Transfers between institutions don’t change contribution room.'
          : 'Room is always measured in CAD. For a USD deposit, enter the CAD amount.'}
      </p>
      <div className="stack">
        <button type="submit" className="btn btn-primary" disabled={saving}>Save {NOUN[draft.kind]}</button>
        {flow && <button type="button" className="btn btn-destructive" disabled={saving} onClick={() => void remove()}>Delete {NOUN[flow.kind]}</button>}
      </div>
    </form>
  );
}
