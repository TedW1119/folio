import { useMemo, useRef, useState } from 'react';
import { applyBrokerImport } from '../../db/repo';
import { formatDate } from '../../domain/dates';
import { formatMoney, formatShares } from '../../domain/format';
import { newId } from '../../domain/id';
import { planImport } from '../../domain/import/plan';
import type { BrokerAccount, BrokerParse } from '../../domain/import/types';
import { ACCOUNT_TYPE_LABEL, CASH_FLOW_LABEL, type Account, type CashFlow, type Trade } from '../../domain/types';
import { useRun } from '../components/ErrorBanner';
import { Field } from '../components/Form';
import { Sheet, type SheetHandle } from '../components/Sheet';
import { useToast } from '../components/Toast';

const NEW = 'NEW';
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Preselects the obvious Folio account: same type, ideally named after the broker; otherwise a new one. */
function suggest(b: BrokerAccount, accounts: Account[]): string {
  const sameType = accounts.filter((a) => a.type === b.type && !a.brokerRef);
  return (sameType.find((a) => a.name.toLowerCase().includes(b.broker.toLowerCase())) ?? sameType[0])?.id ?? NEW;
}

function newAccountName(b: BrokerAccount, accounts: Account[]): string {
  const base = `${b.broker} ${ACCOUNT_TYPE_LABEL[b.type]}`;
  return accounts.some((a) => a.name === base) ? `${base} ${b.label.slice(b.label.indexOf('ending'))}` : base;
}

interface Props {
  parse: BrokerParse;
  accounts: Account[];
  trades: Trade[];
  cashFlows: CashFlow[];
  onClose: () => void;
}

export function ImportSheet({ parse, accounts, trades, cashFlows, onClose }: Props) {
  const sheet = useRef<SheetHandle>(null);
  const toast = useToast();
  const { run, busy } = useRun();
  const linked = useMemo(() => new Map(accounts.filter((a) => a.brokerRef).map((a) => [a.brokerRef!, a])), [accounts]);
  const unmatched = parse.accounts.filter((b) => !linked.has(b.ref));
  const [choice, setChoice] = useState<Record<string, string>>(() => Object.fromEntries(unmatched.map((b) => [b.ref, suggest(b, accounts)])));
  const [newIds] = useState<Record<string, string>>(() => Object.fromEntries(parse.accounts.map((b) => [b.ref, newId()])));

  const accountFor = useMemo(() => Object.fromEntries(parse.accounts.map((b) => {
    const id = linked.get(b.ref)?.id ?? (choice[b.ref] === NEW ? newIds[b.ref] : choice[b.ref]);
    return [b.ref, id];
  })), [parse.accounts, linked, choice, newIds]);
  const plan = useMemo(() => planImport(parse, accountFor, { trades, cashFlows }), [parse, accountFor, trades, cashFlows]);

  const total = plan.trades.length + plan.flows.length;
  const deposits = plan.flows.filter((f) => f.kind === 'DEPOSIT').length;
  const withdrawals = plan.flows.length - deposits;
  const parts = [
    deposits && plural(deposits, 'deposit'), withdrawals && plural(withdrawals, 'withdrawal'), plan.trades.length && plural(plan.trades.length, 'trade'),
  ].filter(Boolean).join(', ');
  const kinds = [...new Set(parse.untrackedKinds)].join(', ');
  const sorted = [
    ...plan.flows.map((f) => ({ id: f.id, date: f.date, text: `${CASH_FLOW_LABEL[f.kind]} ${formatMoney(f.amountCad)}` })),
    ...plan.trades.map((t) => ({ id: t.id, date: t.executedAt.slice(0, 10),
      text: `${t.side === 'BUY' ? 'Buy' : 'Sell'} ${formatShares(t.shares)} ${t.ticker}` })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  async function add() {
    const used = new Set([...plan.trades, ...plan.flows].map((x) => x.accountId));
    const now = new Date().toISOString();
    const newAccounts: Account[] = parse.accounts
      .filter((b) => !linked.has(b.ref) && choice[b.ref] === NEW && used.has(newIds[b.ref]))
      .map((b) => ({ id: newIds[b.ref], name: newAccountName(b, accounts), type: b.type, createdAt: now, brokerRef: b.ref }));
    const links = parse.accounts
      .filter((b) => !linked.has(b.ref) && choice[b.ref] !== NEW)
      .map((b) => ({ accountId: choice[b.ref], brokerRef: b.ref }));
    let added = 0;
    const ok = await run(async () => {
      added = await applyBrokerImport({ newAccounts, links, trades: plan.trades, cashFlows: plan.flows });
    });
    if (!ok) return;
    toast(`Added ${plural(added, 'item')} from ${parse.broker}`);
    sheet.current?.close();
  }

  return (
    <Sheet ref={sheet} title={`Import from ${parse.broker}`} onClose={onClose}>
      {unmatched.length > 0 && (
        <>
          <h3 className="section-header">Accounts</h3>
          <div className="group">
            {unmatched.map((b) => {
              const options = accounts.filter((a) => a.type === b.type);
              return (
                <Field key={b.ref} id={`imp-${b.ref}`} label={b.label}>
                  <select id={`imp-${b.ref}`} value={choice[b.ref]} onChange={(e) => setChoice({ ...choice, [b.ref]: e.target.value })}>
                    {options.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    <option value={NEW}>Create new account</option>
                  </select>
                </Field>
              );
            })}
          </div>
          <p className="section-footer">Folio remembers these, so the next import goes to the same accounts.</p>
        </>
      )}

      <h3 className="section-header">Summary</h3>
      <div className="group" role="list" aria-label="Import summary">
        <div className="row" role="listitem"><span className="row-main">{total > 0 ? `${total} new: ${parts}` : 'Nothing new'}</span></div>
        <div className="row" role="listitem"><span className="row-main">{plan.existing} already in Folio</span></div>
        {parse.untracked > 0 && (
          <div className="row" role="listitem"><span className="row-main">{parse.untracked} not tracked ({kinds})</span></div>
        )}
        {plan.skipped.length > 0 && (
          <div className="row" role="listitem">
            <span className="row-main loss">{plural(plan.skipped.length, 'sale')} skipped: no matching buy</span>
          </div>
        )}
      </div>

      {sorted.length > 0 && (
        <details className="import-details">
          <summary>Show new items</summary>
          <div className="group">
            {sorted.map((item) => (
              <div key={item.id} className="row">
                <span className="row-main">{item.text}</span>
                <span className="row-value">{formatDate(item.date)}</span>
              </div>
            ))}
          </div>
        </details>
      )}

      <div className="stack">
        <button type="button" className="btn btn-primary" disabled={busy || total === 0} onClick={() => void add()}>
          {total === 0 ? 'Nothing new to add' : `Add ${plural(total, 'Item')}`}
        </button>
      </div>
    </Sheet>
  );
}
