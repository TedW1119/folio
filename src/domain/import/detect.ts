import { parseCsv, toRecords } from './csv';
import { parseQuestrade, QT_COLUMNS } from './questrade';
import { BrokerFileError, type BrokerParse } from './types';
import { parseWealthsimple, WS_COLUMNS } from './wealthsimple';
import { readXlsxRows } from './xlsx';

const UNKNOWN = 'Folio can’t read this file. Choose an activity export from Wealthsimple (CSV) or Questrade (Excel).';

const hasColumns = (header: string[], columns: readonly string[]) => columns.every((c) => header.includes(c));

/** Reads a Wealthsimple CSV or a Questrade XLSX/CSV export. Throws BrokerFileError with a message for the user. */
export function parseBrokerFile(bytes: Uint8Array): BrokerParse {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK": .xlsx is a zip
  const rows = isZip ? readXlsxRows(bytes) : parseCsv(new TextDecoder('utf-8').decode(bytes));
  const header = (rows[0] ?? []).map((h) => h.trim());
  if (hasColumns(header, WS_COLUMNS)) return parseWealthsimple(toRecords(rows));
  if (hasColumns(header, QT_COLUMNS)) return parseQuestrade(toRecords(rows));
  throw new BrokerFileError(UNKNOWN);
}
