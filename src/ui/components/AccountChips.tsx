import { useEffect, useRef } from 'react';
import type { Account } from '../../domain/types';
import { motionReduced } from '../motion';

/** Horizontally scrolling account filter: "All accounts" then each account. 'ALL' means no filter. */
export function AccountChips({ accounts, value, onChange }: { accounts: Account[]; value: string; onChange: (id: string) => void }) {
  const options = [{ id: 'ALL', name: 'All accounts' }, ...accounts];
  const row = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  // Bring a newly selected chip fully into view. Only the row scrolls horizontally; the page never moves.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = row.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    const box = row.current;
    if (!el || !box || typeof box.scrollTo !== 'function') return;
    const pad = 20;
    let left: number | null = null;
    if (el.offsetLeft - pad < box.scrollLeft) left = el.offsetLeft - pad;
    else if (el.offsetLeft + el.offsetWidth + pad > box.scrollLeft + box.clientWidth) left = el.offsetLeft + el.offsetWidth + pad - box.clientWidth;
    if (left !== null) box.scrollTo({ left, behavior: motionReduced() ? 'auto' : 'smooth' });
  }, [value]);

  return (
    <div className="chips" role="radiogroup" aria-label="Account" ref={row}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} className="chip" onClick={() => onChange(o.id)}>
          <span>{o.name}</span>
        </button>
      ))}
    </div>
  );
}
