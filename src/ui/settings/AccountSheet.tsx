import { useState, type FormEvent } from 'react';
import { addAccount, deleteAccount, renameAccount } from '../../db/repo';
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABEL, type Account, type AccountType } from '../../domain/types';
import { Field } from '../components/Form';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';

export function AccountSheet({ account, onClose }: { account?: Account; onClose: () => void }) {
  const toast = useToast();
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
    if (account) await renameAccount(account.id, name);
    else await addAccount(name, type);
    onClose();
  }

  async function remove() {
    if (!account) return;
    try {
      await deleteAccount(account.id);
      toast('Account deleted');
      onClose();
    } catch (err) {
      setDeleteError((err as Error).message);
    }
  }

  return (
    <Sheet title={account ? 'Edit Account' : 'New Account'} onClose={onClose} dirty={dirty}>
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
          <button type="submit" className="btn btn-primary">{account ? 'Save Account' : 'Add Account'}</button>
          {account && <button type="button" className="btn btn-destructive" onClick={() => void remove()}>Delete Account</button>}
          {deleteError && <p className="section-footer loss" role="alert">{deleteError}</p>}
        </div>
      </form>
    </Sheet>
  );
}
