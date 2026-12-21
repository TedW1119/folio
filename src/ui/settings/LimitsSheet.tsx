import { useRef, useState, type FormEvent } from 'react';
import { updateSettings } from '../../db/repo';
import { yearOf } from '../../domain/dates';
import { parseAmount } from '../../domain/validation';
import { useRun } from '../components/ErrorBanner';
import { Field } from '../components/Form';
import { Sheet, type SheetHandle } from '../components/Sheet';

export function LimitsSheet({ limits, today, onClose }: { limits: Record<number, number>; today: string; onClose: () => void }) {
  const sheet = useRef<SheetHandle>(null);
  const years: number[] = [];
  for (let y = yearOf(today) + 1; y >= 2009; y--) years.push(y);
  const toText = (y: number) => (limits[y] !== undefined ? String(limits[y]) : '');
  const [values, setValues] = useState<Record<number, string>>(() => Object.fromEntries(years.map((y) => [y, toText(y)])));
  const { run, busy } = useRun();
  const [error, setError] = useState('');
  const dirty = years.some((y) => values[y] !== toText(y));

  async function save(e: FormEvent) {
    e.preventDefault();
    const next: Record<number, number> = {};
    for (const y of years) {
      const s = values[y].trim();
      if (s === '') continue;
      const n = parseAmount(s);
      if (n === null || n < 0) {
        setError(`Check the limit for ${y}.`);
        return;
      }
      next[y] = n;
    }
    setError('');
    if (await run(() => updateSettings({ tfsaAnnualLimits: next }))) sheet.current?.close();
  }

  return (
    <Sheet ref={sheet} title="TFSA Annual Limits" onClose={onClose} dirty={dirty}>
      <form onSubmit={save} noValidate>
        <p className="section-footer" style={{ marginBottom: 12 }}>
          Each year’s TFSA limit is announced in the fall. Add it here once it’s announced.
        </p>
        <div className="group">
          {years.map((y) => (
            <Field key={y} id={`l-${y}`} label={String(y)}>
              <input id={`l-${y}`} inputMode="decimal" value={values[y]} placeholder="Not announced"
                onChange={(e) => setValues({ ...values, [y]: e.target.value })} />
            </Field>
          ))}
        </div>
        {error && <p className="section-footer loss" role="alert">{error}</p>}
        <div className="stack"><button type="submit" className="btn btn-primary" disabled={busy}>Save Limits</button></div>
      </form>
    </Sheet>
  );
}
