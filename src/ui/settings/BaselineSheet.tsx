import { useRef, useState, type FormEvent } from 'react';
import { getSettings, saveBaseline } from '../../db/repo';
import { todayIso, yearOf } from '../../domain/dates';
import { FHSA_FIRST_YEAR, fhsaFromHistory, historyMode, tfsaFromHistory } from '../../domain/room/history';
import { TFSA_ANNUAL_LIMITS } from '../../domain/tfsaLimits';
import type { RegisteredType, RoomBaseline } from '../../domain/types';
import { parseAmount } from '../../domain/validation';
import { useRun } from '../components/ErrorBanner';
import { Field } from '../components/Form';
import { Sheet, type SheetHandle } from '../components/Sheet';

const HISTORY_HELP: Record<'TFSA' | 'FHSA', string> = {
  TFSA: 'Folio works out your room from the year you turned 18, or the year you moved to Canada if that was later. Log every TFSA deposit and withdrawal since then in Activity.',
  FHSA: 'You get the full $8,000 for the year you opened your first FHSA, whatever the date. Log every FHSA deposit since then in Activity.',
};

const RRSP_HELP = 'Enter the RRSP deduction limit from your latest Notice of Assessment. Deposits from the as-of date on reduce it.';

export function BaselineSheet({ type, baseline, onClose }: { type: RegisteredType; baseline?: RoomBaseline; onClose: () => void }) {
  const sheet = useRef<SheetHandle>(null);
  const initialRoom = baseline ? String(baseline.roomCad) : '';
  const initialAsOf = baseline?.asOf ?? todayIso();
  const [room, setRoom] = useState(initialRoom);
  const [asOf, setAsOf] = useState(initialAsOf);
  // TFSA and FHSA room is always worked out from your history; only RRSP is typed in.
  const fromHistory = type === 'TFSA' || type === 'FHSA';
  const saved = baseline ? historyMode(baseline, TFSA_ANNUAL_LIMITS) : null;
  const initialYear = saved ? String('year' in saved ? saved.year : saved.openedYear) : '';
  const [year, setYear] = useState(initialYear);
  const { run, busy } = useRun();
  const [errors, setErrors] = useState<{ room?: string; asOf?: string; year?: string }>({});
  const dirty = year !== initialYear || room !== initialRoom || asOf !== initialAsOf;

  async function saveFromHistory() {
    const y = Number(year.trim());
    const thisYear = yearOf(todayIso());
    const min = type === 'FHSA' ? FHSA_FIRST_YEAR : 1900;
    if (!/^\d{4}$/.test(year.trim()) || y < min || y > thisYear) {
      setErrors({
        year: type === 'FHSA'
          ? `FHSAs started in ${FHSA_FIRST_YEAR}. Enter a year from ${FHSA_FIRST_YEAR} to this year.`
          : 'Enter a year from 1900 to this year.',
      });
      return;
    }
    setErrors({});
    const ok = await run(async () =>
      saveBaseline(type === 'FHSA' ? fhsaFromHistory(y) : tfsaFromHistory(y, (await getSettings()).tfsaAnnualLimits)));
    if (ok) sheet.current?.close();
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (fromHistory) return saveFromHistory();
    const errs: typeof errors = {};
    const roomCad = parseAmount(room);
    if (roomCad === null) errs.room = 'Enter your room in dollars.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) errs.asOf = 'Choose a date.';
    setErrors(errs);
    if (Object.keys(errs).length > 0 || roomCad === null) return;
    const ok = await run(() => saveBaseline({ type, roomCad, asOf }));
    if (ok) sheet.current?.close();
  }

  return (
    <Sheet ref={sheet} title={`${type} Room`} onClose={onClose} dirty={dirty}>
      <form onSubmit={save} noValidate>
        {fromHistory ? (
          <div className="group">
            <Field id="b-year" label={type === 'FHSA' ? 'Year You Opened It' : 'Year You Turned 18'} error={errors.year}>
              <input id="b-year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)}
                placeholder={type === 'FHSA' ? '2024' : '2020'} />
            </Field>
          </div>
        ) : (
        <div className="group">
          <Field id="b-room" label="Room (CAD)" error={errors.room}>
            <input id="b-room" inputMode="decimal" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="0.00" />
          </Field>
          <Field id="b-asof" label="As Of" error={errors.asOf}>
            <input id="b-asof" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
          </Field>
        </div>
        )}
        <p className="section-footer">{fromHistory ? HISTORY_HELP[type as 'TFSA' | 'FHSA'] : RRSP_HELP}</p>
        <div className="stack"><button type="submit" className="btn btn-primary" disabled={busy}>Save Room</button></div>
      </form>
    </Sheet>
  );
}
