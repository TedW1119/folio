import type { Account } from '../../domain/types';

/** Horizontally scrolling account filter: "All accounts" then each account. 'ALL' means no filter. */
export function AccountChips({ accounts, value, onChange }: { accounts: Account[]; value: string; onChange: (id: string) => void }) {
  const options = [{ id: 'ALL', name: 'All accounts' }, ...accounts];
  return (
    <div className="chips" role="radiogroup" aria-label="Account">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} className="chip" onClick={() => onChange(o.id)}>
          <span>{o.name}</span>
        </button>
      ))}
    </div>
  );
}
