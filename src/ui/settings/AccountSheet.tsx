import { useRef, useState, type FormEvent } from 'react';
import { AccountHasActivityError, addAccount, deleteAccount, renameAccount } from '../../db/repo';
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABEL, type Account, type AccountType } from '../../domain/types';
import { useRun } from '../components/ErrorBanner';
import { Field } from '../components/Form';
import { Sheet, type SheetHandle } from '../components/Sheet';
import { useToast } from '../components/Toast';

export function AccountSheet({ account, onClose }: { account?: Account; onClose: () => void }) {
  const sheet = useRef<SheetHandle>(null);
  const toast = useToast();
  const { run, busy } = useRun();
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'TFSA');
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const dirty = name !== (account?.name ?? '') || type !== (account?.type ?? 'TFSA');

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a name, like “Wealthsimple TFSA”.');
      return;
    }
    const ok = await run(() => (account ? renameAccount(account.id, name) : addAccount(name, type)));
    if (ok) sheet.current?.close();
  }

  async function remove() {
    if (!account) return;
    // "Has activity" is shown inline; any other failure is a storage error for the banner.
    const outcome = { blocked: false };
    const ok = await run(async () => {
      try {
        await deleteAccount(account.id);
      } catch (err) {
        if (!(err instanceof AccountHasActivityError)) throw err;
        outcome.blocked = true;
        setDeleteError(err.message);
      }
    });
    if (!ok || outcome.blocked) return;
    toast('Account deleted');
    sheet.current?.close();
  }

  return (
    <Sheet ref={sheet} title={account ? 'Edit Account' : 'New Account'} onClose={onClose} dirty={dirty}>
      <form onSubmit={save} noValidate>
        <div className="group">
          <Field id="a-name" label="Name" error={error}>
            <input id="a-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Wealthsimple TFSA" autoComplete="off" />
          </Field>
          <Field id="a-type" label="Type">
            <select id="a-type" value={type} onChange={(e) => setType(e.target.value as AccountType)} disabled={!!account}>
              {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{ACCOUNT_TYPE_LABEL[t]}</option>)}
            </select>
          </Field>
        </div>
        {account && <p className="section-footer">An account’s type can’t change after it’s created.</p>}
        <div className="stack">
          <button type="submit" className="btn btn-primary" disabled={busy}>{account ? 'Save Account' : 'Add Account'}</button>
          {account && <button type="button" className="btn btn-destructive" disabled={busy} onClick={() => void remove()}>Delete Account</button>}
          {deleteError && <p className="section-footer loss" role="alert">{deleteError}</p>}
        </div>
      </form>
    </Sheet>
  );
}
