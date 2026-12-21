import { useMemo, useState, type ReactNode } from 'react';
import { formatDate, formatShortDate, yearOf } from '../../domain/dates';
import { formatMoney } from '../../domain/format';
import { FHSA_LIFETIME } from '../../domain/room/fhsa';
import { RRSP_BUFFER } from '../../domain/room/rrsp';
import { roomSummary } from '../../domain/room/summary';
import { ACCOUNT_TYPE_LABEL, type AccountType, type RegisteredType } from '../../domain/types';
import { Money } from '../components/Money';
import { NavBar } from '../components/NavBar';
import { ProgressBar } from '../components/ProgressBar';
import { BaselineSheet } from '../settings/BaselineSheet';
import type { ScreenProps } from './types';

function RoomCard({ type, children }: { type: AccountType; children: ReactNode }) {
  return (
    <section className="room-section" aria-labelledby={`room-${type}`}>
      <h2 className="room-type" id={`room-${type}`}>{ACCOUNT_TYPE_LABEL[type]}</h2>
      {children}
    </section>
  );
}

function SetupPrompt({ type, onSetUp }: { type: RegisteredType; onSetUp: (type: RegisteredType) => void }) {
  const caption = type === 'RRSP'
    ? 'Set your RRSP room from your latest Notice of Assessment to start tracking.'
    : `Enter how much ${type} room you have to start tracking.`;
  return (
    <>
      <p className="room-caption">{caption}</p>
      <button type="button" className="btn btn-plain" onClick={() => onSetUp(type)}>Set Up {type} Room</button>
    </>
  );
}

function Remaining({ amount }: { amount: number }) {
  if (amount >= 0) {
    return (
      <>
        <Money amount={amount} className="room-amount" />
        <div className="room-caption">left to contribute</div>
      </>
    );
  }
  return (
    <>
      <Money amount={0} className="room-amount loss" />
      <p className="room-warning" role="alert"><span aria-hidden="true">⚠︎ </span>Over-contributed by {formatMoney(-amount)}</p>
    </>
  );
}

export function RoomScreen({ data, today }: ScreenProps) {
  const [setupType, setSetupType] = useState<RegisteredType | null>(null);
  const thisYear = yearOf(today);
  const summary = useMemo(
    () => roomSummary(data.accounts, data.cashFlows, data.baselines, data.settings.tfsaAnnualLimits, today),
    [data.accounts, data.cashFlows, data.baselines, data.settings.tfsaAnnualLimits, today],
  );
  const baseline = (type: RegisteredType) => data.baselines.find((b) => b.type === type);
  const sinceLabel = (asOf: string) => (yearOf(asOf) === thisYear ? ` since ${formatShortDate(asOf)}` : '');

  const tfsa = summary.TFSA, tfsaBase = baseline('TFSA');
  const fhsa = summary.FHSA, fhsaBase = baseline('FHSA');
  const rrsp = summary.RRSP, rrspBase = baseline('RRSP');
  const nonreg = summary.NONREG;
  // FHSA and RRSP are optional: only show their cards once there's an account or a baseline for them.
  const relevant = (type: RegisteredType) => !!baseline(type) || data.accounts.some((a) => a.type === type);

  return (
    <div className="screen">
      <NavBar title="Room" />
      <p className="footnote">As of {formatDate(today)}. Only deposits and withdrawals count, not trades.</p>

      <RoomCard type="TFSA">
        {!tfsa || !tfsaBase ? <SetupPrompt type="TFSA" onSetUp={setSetupType} /> : (
          <>
            <Remaining amount={tfsa.remaining} />
            <ProgressBar label="TFSA contributed this year" value={tfsa.depositsThisYear} max={tfsa.depositsThisYear + Math.max(tfsa.remaining, 0)}
              tone={tfsa.remaining < 0 ? 'loss' : undefined} />
            <dl className="room-details">
              <dt>Deposited in {thisYear}{sinceLabel(tfsaBase.asOf)}</dt><dd className="num">{formatMoney(tfsa.depositsThisYear)}</dd>
              <dt>Withdrawn in {thisYear}, returns Jan 1, {thisYear + 1}</dt><dd className="num">{formatMoney(tfsa.withdrawalsReturningNextYear)}</dd>
              <dt>Counting since</dt><dd className="num">{formatDate(tfsaBase.asOf)}</dd>
            </dl>
            {tfsa.missingLimitYears.length > 0 && (
              <p className="room-warning warn">Enter the TFSA limit for {tfsa.missingLimitYears.join(', ')} in Settings.</p>
            )}
          </>
        )}
      </RoomCard>

      {relevant('FHSA') && <RoomCard type="FHSA">
        {!fhsa || !fhsaBase ? <SetupPrompt type="FHSA" onSetUp={setSetupType} /> : (
          <>
            <Remaining amount={fhsa.remaining} />
            <ProgressBar label="FHSA lifetime contributed" value={fhsa.lifetimeContributed} max={FHSA_LIFETIME}
              tone={fhsa.remaining < 0 ? 'loss' : undefined} />
            <dl className="room-details">
              <dt>Deposited in {thisYear}{sinceLabel(fhsaBase.asOf)}</dt><dd className="num">{formatMoney(fhsa.depositsThisYear)}</dd>
              <dt>Lifetime contributed</dt><dd className="num">{formatMoney(fhsa.lifetimeContributed)} of {formatMoney(FHSA_LIFETIME)}</dd>
              <dt>Opened</dt><dd className="num">{fhsaBase.asOf.slice(0, 4)}</dd>
            </dl>
            <p className="footnote">Withdrawals don’t restore FHSA room.</p>
          </>
        )}
      </RoomCard>}

      {relevant('RRSP') && <RoomCard type="RRSP">
        {!rrsp || !rrspBase ? <SetupPrompt type="RRSP" onSetUp={setSetupType} /> : (
          <>
            {rrsp.status === 'OK' && <Remaining amount={rrsp.remaining} />}
            {rrsp.status === 'USING_BUFFER' && (
              <>
                <Money amount={0} className="room-amount" />
                <p className="room-warning warn">Using {formatMoney(-rrsp.remaining)} of the {formatMoney(RRSP_BUFFER)} over-contribution buffer</p>
              </>
            )}
            {rrsp.status === 'OVER' && (
              <>
                <Money amount={0} className="room-amount loss" />
                <p className="room-warning" role="alert">
                  <span aria-hidden="true">⚠︎ </span>Over-contributed by {formatMoney(rrsp.overBy)} beyond the {formatMoney(RRSP_BUFFER)} buffer
                </p>
              </>
            )}
            <ProgressBar label="RRSP room used" value={rrsp.depositsSinceAsOf} max={rrspBase.roomCad}
              tone={rrsp.status === 'OVER' ? 'loss' : rrsp.status === 'USING_BUFFER' ? 'warn' : undefined} />
            <dl className="room-details">
              <dt>Deposited since {formatDate(rrspBase.asOf)}</dt><dd className="num">{formatMoney(rrsp.depositsSinceAsOf)}</dd>
              <dt>Deduction limit from NOA</dt><dd className="num">{formatMoney(rrspBase.roomCad)}</dd>
            </dl>
            <p className="footnote">Update this each year from your Notice of Assessment.</p>
          </>
        )}
      </RoomCard>}

      <RoomCard type="NONREG">
        <Money amount={nonreg.net} className="room-amount" />
        <div className="room-caption">net deposited, no limit</div>
        <dl className="room-details">
          <dt>Deposited</dt><dd className="num">{formatMoney(nonreg.deposited)}</dd>
          <dt>Withdrawn</dt><dd className="num">{formatMoney(nonreg.withdrawn)}</dd>
        </dl>
      </RoomCard>

      {data.accounts.some((a) => a.type === 'DPSP') && (
        <RoomCard type="DPSP">
          <Money amount={summary.DPSP.net} className="room-amount" />
          <div className="room-caption">employer contributions, don’t use your RRSP room</div>
          <dl className="room-details">
            <dt>Contributed</dt><dd className="num">{formatMoney(summary.DPSP.deposited)}</dd>
            <dt>Withdrawn</dt><dd className="num">{formatMoney(summary.DPSP.withdrawn)}</dd>
          </dl>
          <p className="footnote">They lower next year’s RRSP room instead. Your next Notice of Assessment includes that.</p>
        </RoomCard>
      )}

      {setupType && <BaselineSheet type={setupType} baseline={baseline(setupType)} onClose={() => setSetupType(null)} />}
    </div>
  );
}
