import { useRef, useState, type FormEvent } from 'react';
import { saveBaseline } from '../../db/repo';
import { todayIso } from '../../domain/dates';
import type { RegisteredType, RoomBaseline } from '../../domain/types';
import { parseAmount } from '../../domain/validation';
import { useRun } from '../components/ErrorBanner';
import { Field } from '../components/Form';
import { Sheet, type SheetHandle } from '../components/Sheet';

const HELP: Record<RegisteredType, string> = {
  TFSA: 'Enter the room CRA My Account shows and the date it applies to (usually January 1). The room is as of the start of that day, so log every deposit and withdrawal from that date on in Activity.',
  FHSA: 'Enter your FHSA participation room from CRA My Account and the total you’ve contributed to FHSAs so far. Log deposits from the as-of date on in Activity.',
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
  const { run, busy } = useRun();
  const [errors, setErrors] = useState<{ room?: string; asOf?: string; lifetime?: string }>({});
  const dirty = room !== initialRoom || asOf !== initialAsOf || lifetime !== initialLifetime;

  async function save(e: FormEvent) {
    e.preventDefault();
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
        <p className="section-footer">{HELP[type]}</p>
        <div className="stack"><button type="submit" className="btn btn-primary" disabled={busy}>Save Room</button></div>
      </form>
    </Sheet>
  );
}
