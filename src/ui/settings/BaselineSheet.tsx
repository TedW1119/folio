import { useRef, useState, type FormEvent } from 'react';
import { getSettings, saveBaseline } from '../../db/repo';
import { todayIso, yearOf } from '../../domain/dates';
import { fhsaFromHistory, historyMode, tfsaFromHistory } from '../../domain/room/history';
import { TFSA_ANNUAL_LIMITS } from '../../domain/tfsaLimits';
import type { RegisteredType, RoomBaseline } from '../../domain/types';
import { parseAmount } from '../../domain/validation';
import { useRun } from '../components/ErrorBanner';
import { Field } from '../components/Form';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet, type SheetHandle } from '../components/Sheet';

type Mode = 'history' | 'manual';

const HISTORY_HELP: Record<'TFSA' | 'FHSA', string> = {
  TFSA: 'Folio works out your room from the year you turned 18, or the year you moved to Canada if that was later. Log every TFSA deposit and withdrawal since then in Activity.',
  FHSA: 'Folio starts your room on the day you opened your first FHSA. Log every FHSA deposit since then in Activity.',
};

const HELP: Record<RegisteredType, string> = {
  TFSA: 'Enter how much TFSA room you have and the date it applies to. The room is as of the start of that day, so log every deposit and withdrawal from that date on in Activity.',
  FHSA: 'Enter how much FHSA room you have this year and the total you’ve contributed to FHSAs so far. Log deposits from the as-of date on in Activity.',
  RRSP: 'Enter the RRSP deduction limit from your latest Notice of Assessment. Deposits from the as-of date on reduce it.',
};

export function BaselineSheet({ type, baseline, onClose }: { type: RegisteredType; baseline?: RoomBaseline; onClose: () => void }) {
  const sheet = useRef<SheetHandle>(null);
  const initialRoom = baseline ? String(baseline.roomCad) : '';
  const initialAsOf = baseline?.asOf ?? todayIso();
  const initialLifetime = baseline?.fhsaLifetimeContributed !== undefined ? String(baseline.fhsaLifetimeContributed) : '';
  const [room, setRoom] = useState(initialRoom);
  const [asOf, setAsOf] = useState(initialAsOf);
  const [lifetime, setLifetime] = useState(initialLifetime);
  const canUseHistory = type === 'TFSA' || type === 'FHSA';
  const saved = baseline ? historyMode(baseline, TFSA_ANNUAL_LIMITS) : null;
  const initialMode: Mode = canUseHistory && (!baseline || saved) ? 'history' : 'manual';
  const initialYear = saved && 'year' in saved ? String(saved.year) : '';
  const [mode, setMode] = useState<Mode>(initialMode);
  const [year, setYear] = useState(initialYear);
  const { run, busy } = useRun();
  const [errors, setErrors] = useState<{ room?: string; asOf?: string; lifetime?: string; year?: string }>({});
  const dirty = mode !== initialMode || year !== initialYear || room !== initialRoom || asOf !== initialAsOf || lifetime !== initialLifetime;

  async function saveFromHistory() {
    if (type === 'TFSA') {
      const y = Number(year.trim());
      if (!/^\d{4}$/.test(year.trim()) || y < 1900 || y > yearOf(todayIso())) {
        setErrors({ year: 'Enter a year from 1900 to this year.' });
        return;
      }
      setErrors({});
      const ok = await run(async () => saveBaseline(tfsaFromHistory(y, (await getSettings()).tfsaAnnualLimits)));
      if (ok) sheet.current?.close();
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
      setErrors({ asOf: 'Choose the date you opened your first FHSA.' });
      return;
    }
    setErrors({});
    const ok = await run(() => saveBaseline(fhsaFromHistory(asOf)));
    if (ok) sheet.current?.close();
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (canUseHistory && mode === 'history') return saveFromHistory();
    const errs: typeof errors = {};
    const roomCad = parseAmount(room);
    if (roomCad === null) errs.room = 'Enter your room in dollars.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) errs.asOf = 'Choose a date.';
    let lifetimeCad: number | undefined;
    if (type === 'FHSA') {
      const v = lifetime.trim() === '' ? 0 : parseAmount(lifetime);
      if (v === null || v < 0) errs.lifetime = 'Enter 0 or more.';
      else lifetimeCad = v;
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0 || roomCad === null) return;
    const ok = await run(() => saveBaseline({ type, roomCad, asOf, ...(type === 'FHSA' ? { fhsaLifetimeContributed: lifetimeCad } : {}) }));
    if (ok) sheet.current?.close();
  }

  return (
    <Sheet ref={sheet} title={`${type} Room`} onClose={onClose} dirty={dirty}>
      <form onSubmit={save} noValidate>
        {canUseHistory && (
          <div className="sheet-section">
            <SegmentedControl label="How to set room" value={mode} onChange={(m) => { setMode(m); setErrors({}); }}
              options={[{ value: 'history', label: 'Full history' }, { value: 'manual', label: 'Enter room' }]} />
          </div>
        )}
        {canUseHistory && mode === 'history' ? (
          <div className="group">
            {type === 'TFSA' ? (
              <Field id="b-year" label="Year You Turned 18" error={errors.year}>
                <input id="b-year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2020" />
              </Field>
            ) : (
              <Field id="b-opened" label="Date Opened" error={errors.asOf}>
                <input id="b-opened" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
              </Field>
            )}
          </div>
        ) : (
        <div className="group">
          <Field id="b-room" label="Room (CAD)" error={errors.room}>
            <input id="b-room" inputMode="decimal" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="0.00" />
          </Field>
          <Field id="b-asof" label="As Of" error={errors.asOf}>
            <input id="b-asof" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
          </Field>
          {type === 'FHSA' && (
            <Field id="b-lifetime" label="Lifetime Contributed" error={errors.lifetime}>
              <input id="b-lifetime" inputMode="decimal" value={lifetime} onChange={(e) => setLifetime(e.target.value)} placeholder="0.00" />
            </Field>
          )}
        </div>
        )}
        <p className="section-footer">{canUseHistory && mode === 'history' ? HISTORY_HELP[type as 'TFSA' | 'FHSA'] : HELP[type]}</p>
        <div className="stack"><button type="submit" className="btn btn-primary" disabled={busy}>Save Room</button></div>
      </form>
    </Sheet>
  );
}
