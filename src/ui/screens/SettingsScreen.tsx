import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { getPreImport, importReplacing, restorePreImport, updateSettings } from '../../db/repo';
import { parseBackup } from '../../domain/backup';
import { formatDate, formatInstant } from '../../domain/dates';
import { formatMoney } from '../../domain/format';
import { ACCOUNT_TYPE_LABEL, REGISTERED_TYPES, type Account, type RegisteredType, type RoomBaseline } from '../../domain/types';
import { parseAmount } from '../../domain/validation';
import { readFileBytes, readFileText, useExportBackup } from '../backupActions';
import { parseBrokerFile } from '../../domain/import/detect';
import { BrokerFileError, type BrokerParse } from '../../domain/import/types';
import { ImportSheet } from '../settings/ImportSheet';
import { useRun } from '../components/ErrorBanner';
import { Field } from '../components/Form';
import { IconChevronRight } from '../components/Icons';
import { NavBar } from '../components/NavBar';
import { useToast } from '../components/Toast';
import { AccountSheet } from '../settings/AccountSheet';
import { BaselineSheet } from '../settings/BaselineSheet';
import { LimitsSheet } from '../settings/LimitsSheet';
import { RecurringSheet } from '../settings/RecurringSheet';
import { defaultAccountId } from '../entry/defaults';
import { repeatLabel, type RecurringDeposit } from '../../domain/recurring';
import type { ScreenProps } from './types';

function baselineSummary(b: RoomBaseline): string {
  if (b.type === 'TFSA') return `Since ${b.asOf.slice(0, 4)}`;
  if (b.type === 'FHSA') return `Opened ${b.asOf.slice(0, 4)}`;
  return `${formatMoney(b.roomCad)} as of ${formatDate(b.asOf)}`;
}

type OpenSheet =
  | { kind: 'account'; account?: Account }
  | { kind: 'baseline'; type: RegisteredType }
  | { kind: 'limits' }
  | { kind: 'recurring'; rule?: RecurringDeposit }
  | { kind: 'import'; parse: BrokerParse }
  | null;

export function SettingsScreen({ data, today }: ScreenProps) {
  const toast = useToast();
  const { run } = useRun();
  const onExport = useExportBackup();
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [rateText, setRateText] = useState(String(data.settings.usdCadRate));
  const [rateError, setRateError] = useState('');
  const [importError, setImportError] = useState('');
  const [brokerError, setBrokerError] = useState('');
  const brokerFileRef = useRef<HTMLInputElement>(null);

  async function onBrokerFile(file: File) {
    setBrokerError('');
    try {
      const parse = parseBrokerFile(await readFileBytes(file));
      if (parse.trades.length + parse.flows.length === 0 && parse.untracked === 0) {
        setBrokerError('This file has no activity in it.');
        return;
      }
      setSheet({ kind: 'import', parse });
    } catch (e) {
      setBrokerError(e instanceof BrokerFileError ? e.message : (e as Error).message || 'Couldn’t read the file.');
    }
  }
  const fileRef = useRef<HTMLInputElement>(null);
  const preImportAt = useLiveQuery(async () => (await getPreImport())?.savedAt ?? null, []);


  // Enter saves and then blur fires too; remember what was last submitted so it saves once.
  const lastSubmittedRate = useRef<number | null>(null);
  useEffect(() => {
    setRateText(String(data.settings.usdCadRate));
    lastSubmittedRate.current = null;
  }, [data.settings.usdCadRate]);

  async function saveRate() {
    const r = parseAmount(rateText);
    if (r === null || r <= 0) {
      setRateError('Enter a rate greater than 0, like 1.38.');
      return;
    }
    setRateError('');
    if (r === data.settings.usdCadRate || r === lastSubmittedRate.current) return;
    lastSubmittedRate.current = r;
    if (await run(() => updateSettings({ usdCadRate: r }))) toast('Exchange rate updated');
    else lastSubmittedRate.current = null;
  }

  async function onImportFile(file: File) {
    setImportError('');
    let text: string;
    try {
      text = await readFileText(file);
    } catch (e) {
      setImportError((e as Error).message || 'Couldn’t read the file.');
      return;
    }
    const result = parseBackup(text);
    if (!result.ok) {
      setImportError(result.error);
      return;
    }
    const when = result.exportedAt ? formatInstant(result.exportedAt) : 'an unknown date';
    const question = `Replace all data on this iPhone with the backup from ${when}? `
      + 'Your current data is kept, so you can restore it from Settings.';
    if (!window.confirm(question)) return;
    if (await run(() => importReplacing(result.data))) toast('Backup restored');
  }

  async function onRestorePrevious() {
    if (!preImportAt) return;
    const question = `Restore the data you had before importing on ${formatInstant(preImportAt)}? `
      + 'This replaces what’s on this iPhone now.';
    if (!window.confirm(question)) return;
    if (await run(() => restorePreImport())) toast('Previous data restored');
  }

  return (
    <div className="screen">
      <NavBar title="Settings" />

      <h2 className="section-header">Accounts</h2>
      <div className="group">
        {data.accounts.map((a) => (
          <button key={a.id} type="button" className="row row-button" onClick={() => setSheet({ kind: 'account', account: a })}>
            <span className="row-main"><span className="row-title">{a.name}</span></span>
            <span className="row-value">{ACCOUNT_TYPE_LABEL[a.type]}</span>
            <IconChevronRight />
          </button>
        ))}
        <button type="button" className="row row-button accent" onClick={() => setSheet({ kind: 'account' })}>Add Account</button>
      </div>

      <h2 className="section-header">Exchange rate</h2>
      <div className="group">
        <Field id="s-rate" label="USD → CAD" error={rateError}>
          <input id="s-rate" inputMode="decimal" value={rateText} onChange={(e) => setRateText(e.target.value)}
            onBlur={() => void saveRate()}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void saveRate(); } }} />
        </Field>
      </div>
      <p className="section-footer">CAD per 1 USD. Used to include USD holdings in your CAD totals.</p>

      <h2 className="section-header">Contribution room</h2>
      <div className="group">
        {REGISTERED_TYPES.map((type) => {
          const b = data.baselines.find((x) => x.type === type);
          return (
            <button key={type} type="button" className="row row-button" onClick={() => setSheet({ kind: 'baseline', type })}>
              <span className="row-main">
                <span className="row-title">{type}</span>
                <span className="row-sub num">{b ? baselineSummary(b) : 'Not set'}</span>
              </span>
              <IconChevronRight />
            </button>
          );
        })}
        <button type="button" className="row row-button" onClick={() => setSheet({ kind: 'limits' })}>
          <span className="row-main"><span className="row-title">TFSA Annual Limits</span></span>
          <IconChevronRight />
        </button>
      </div>
      <p className="section-footer">Enter your TFSA and FHSA room from your own records. Find RRSP room on your Notice of Assessment.</p>

      <h2 className="section-header">Repeating deposits</h2>
      <div className="group">
        {(data.settings.recurringDeposits ?? []).map((r) => (
          <button key={r.id} type="button" className="row row-button" onClick={() => setSheet({ kind: 'recurring', rule: r })}>
            <span className="row-main">
              <span className="row-title">{data.accounts.find((a) => a.id === r.accountId)?.name ?? 'Missing account'}</span>
              <span className="row-sub num">{formatMoney(r.amountCad)} {repeatLabel(r.everyWeeks)}, next {formatDate(r.nextDate)}</span>
            </span>
            <IconChevronRight />
          </button>
        ))}
        <button type="button" className="row row-button accent" disabled={data.accounts.length === 0}
          onClick={() => setSheet({ kind: 'recurring' })}>Add Repeating Deposit</button>
      </div>
      <p className="section-footer">
        {data.accounts.length === 0
          ? 'Add an account first.'
          : 'For deposits on a fixed schedule, like payroll contributions. Folio adds each one when you open the app.'}
      </p>

      <h2 className="section-header">Import activity</h2>
      <div className="group">
        <button type="button" className="row row-button accent" onClick={() => brokerFileRef.current?.click()}>
          Import from Wealthsimple or Questrade
        </button>
      </div>
      <input ref={brokerFileRef} type="file" hidden aria-label="Broker activity file"
        accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void onBrokerFile(f);
        }} />
      {brokerError && <p className="section-footer loss" role="alert">{brokerError}</p>}
      <p className="section-footer">
        Export your activity from Wealthsimple or Questrade and pick the file here. Folio adds deposits, withdrawals and trades it
        doesn’t already have. Dividends, interest and fees aren’t tracked.
      </p>

      <h2 className="section-header">Backup</h2>
      <div className="group">
        <button type="button" className="row row-button accent" onClick={() => void onExport()}>Export Backup</button>
        <button type="button" className="row row-button accent" onClick={() => fileRef.current?.click()}>Import Backup</button>
        {preImportAt && (
          <button type="button" className="row row-button accent" onClick={() => void onRestorePrevious()}>
            <span className="row-main">
              <span className="row-title">Restore Previous Data</span>
              <span className="row-sub">Saved before importing on {formatInstant(preImportAt)}</span>
            </span>
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Backup file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void onImportFile(f);
        }} />
      {importError && <p className="section-footer loss" role="alert">{importError}</p>}
      <p className="section-footer">
        {data.settings.lastBackupAt ? `Last backup ${formatInstant(data.settings.lastBackupAt)}.` : 'Never backed up.'} Your data
        only lives on this iPhone. Export a backup regularly and keep it in Files or iCloud Drive.
      </p>

      {sheet?.kind === 'account' && <AccountSheet account={sheet.account} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'baseline' && (
        <BaselineSheet type={sheet.type} baseline={data.baselines.find((b) => b.type === sheet.type)} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'import' && (
        <ImportSheet parse={sheet.parse} accounts={data.accounts} trades={data.trades} cashFlows={data.cashFlows}
          onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'recurring' && (
        <RecurringSheet rule={sheet.rule} accounts={data.accounts} defaultAccountId={defaultAccountId(data)} today={today}
          onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'limits' && <LimitsSheet limits={data.settings.tfsaAnnualLimits} today={today} onClose={() => setSheet(null)} />}
    </div>
  );
}
