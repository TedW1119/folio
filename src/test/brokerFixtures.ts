// SYNTHETIC broker exports for tests: fake account ids, symbols and amounts that reproduce each format's shape.
import { strToU8, zipSync } from 'fflate';

export const WS_HEADER = 'effective_date,effective_time,settlement_date,account_id,account_name,account_type,activity_type,'
  + 'activity_sub_type,description,direction,symbol,underlying symbol,name,currency,quantity,unit_price,commission,net_cash_amount';

export interface WsRow {
  date: string; time?: string; account?: string; type?: string; activity: string; sub?: string; description?: string;
  symbol?: string; currency?: string; quantity?: string; price?: string; commission?: string; net?: string;
}

const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function wsCsv(rows: WsRow[]): string {
  const lines = rows.map((r) => {
    const account = r.account ?? 'TESTTFSA01CAD';
    const type = r.type ?? 'TFSA';
    return [r.date, r.time ?? '10:00:00', '', account, type, type, r.activity, r.sub ?? '-', r.description ?? '', 'LONG',
      r.symbol ?? '', r.symbol ?? '', '', r.currency ?? 'CAD', r.quantity ?? '', r.price ?? '', r.commission ?? '', r.net ?? '']
      .map(q).join(',');
  });
  return `\ufeff${[WS_HEADER, ...lines].join('\n')}\n`;
}

export const QT_HEADER = ['Transaction Date', 'Settlement Date', 'Action', 'Symbol', 'Description', 'Quantity', 'Price', 'Gross Amount',
  'Commission', 'Net Amount', 'Currency', 'Account #', 'Activity Type', 'Account Type'];

export interface QtRow {
  date: string; action: string; symbol?: string; description?: string; quantity?: string; price?: string; commission?: string;
  net?: string; currency?: string; account?: string; activity: string; accountType?: string;
}

export const qtCells = (r: QtRow): string[] => [
  `${r.date} 12:00:00 AM`, `${r.date} 12:00:00 AM`, r.action, r.symbol ?? '', r.description ?? '', r.quantity ?? '0.00000',
  r.price ?? '0.00000000', '0.00', r.commission ?? '0.00', r.net ?? '0.00', r.currency ?? 'CAD', r.account ?? '99990001',
  r.activity, r.accountType ?? 'Individual TFSA',
];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const col = (i: number) => String.fromCharCode(65 + i);

/**
 * Builds a minimal .xlsx: namespaced cells with t="str" like Questrade's export, or shared / inline strings
 * like other spreadsheet tools write, so all three cell kinds are covered.
 */
export function makeXlsx(rows: string[][], mode: 'str' | 'shared' | 'inline' = 'str'): Uint8Array {
  const shared: string[] = [];
  const cell = (v: string, r: number, c: number) => {
    const ref = `${col(c)}${r + 1}`;
    if (mode === 'shared') {
      let i = shared.indexOf(v);
      if (i < 0) i = shared.push(v) - 1;
      return `<x:c r="${ref}" t="s"><x:v>${i}</x:v></x:c>`;
    }
    if (mode === 'inline') return `<x:c r="${ref}" t="inlineStr"><x:is><x:t>${esc(v)}</x:t></x:is></x:c>`;
    return `<x:c r="${ref}" t="str"><x:v>${esc(v)}</x:v></x:c>`;
  };
  const ns = 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const sheet = `<?xml version="1.0" encoding="utf-8"?><x:worksheet ${ns}><x:sheetData>${
    rows.map((row, r) => `<x:row r="${r + 1}">${row.map((v, c) => cell(v, r, c)).join('')}</x:row>`).join('')
  }</x:sheetData></x:worksheet>`;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'xl/workbook.xml': strToU8(`<?xml version="1.0"?><x:workbook ${ns}><x:sheets><x:sheet name="Activities" sheetId="1" r:id="R1" `
      + 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></x:sheets></x:workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet.xml" Id="R1"/>'
      + '</Relationships>'),
    'xl/worksheets/sheet.xml': strToU8(sheet),
  };
  if (mode === 'shared') {
    files['xl/sharedStrings.xml'] = strToU8(`<?xml version="1.0"?><x:sst ${ns}>${shared.map((s) => `<x:si><x:t>${esc(s)}</x:t></x:si>`).join('')}</x:sst>`);
  }
  return zipSync(files);
}

export const qtXlsx = (rows: QtRow[], mode?: 'str' | 'shared' | 'inline') => makeXlsx([QT_HEADER, ...rows.map(qtCells)], mode);
