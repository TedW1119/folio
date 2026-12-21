import { strFromU8, unzipSync } from 'fflate';
import { BrokerFileError } from './types';

const byLocal = (root: Document | Element, name: string): Element[] =>
  Array.from(root.getElementsByTagNameNS('*', name));

/** Column letters of a cell reference ("C12" -> 2). */
function columnIndex(ref: string | null, fallback: number): number {
  const letters = ref?.match(/^[A-Z]+/)?.[0];
  if (!letters) return fallback;
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

const textOf = (el: Element): string => byLocal(el, 't').map((t) => t.textContent ?? '').join('');

/** Reads the first worksheet of an .xlsx file as rows of strings (shared, inline and formula strings; numbers as written). */
export function readXlsxRows(bytes: Uint8Array): string[][] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new BrokerFileError('This file isn’t a valid Excel workbook.');
  }
  const xml = (path: string): Document | null => {
    const key = Object.keys(files).find((k) => k.replace(/^\//, '') === path.replace(/^\//, ''));
    return key ? new DOMParser().parseFromString(strFromU8(files[key]), 'application/xml') : null;
  };

  // workbook.xml names the sheets; its rels say where the first one lives.
  let sheetPath: string | null = null;
  const workbook = xml('xl/workbook.xml');
  const rels = xml('xl/_rels/workbook.xml.rels');
  const first = workbook ? byLocal(workbook, 'sheet')[0] : undefined;
  const rid = first ? Array.from(first.attributes).find((a) => a.localName === 'id')?.value : undefined;
  const rel = rid && rels ? byLocal(rels, 'Relationship').find((r) => r.getAttribute('Id') === rid) : undefined;
  const target = rel?.getAttribute('Target');
  if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
  if (!sheetPath || !xml(sheetPath)) sheetPath = Object.keys(files).find((k) => /^\/?xl\/worksheets\/[^/]+\.xml$/.test(k)) ?? null;
  const sheet = sheetPath ? xml(sheetPath) : null;
  if (!sheet) throw new BrokerFileError('This workbook has no worksheet.');

  const sharedDoc = xml('xl/sharedStrings.xml');
  const shared = sharedDoc ? byLocal(sharedDoc, 'si').map(textOf) : [];

  return byLocal(sheet, 'row').map((row) => {
    const out: string[] = [];
    byLocal(row, 'c').forEach((c, i) => {
      const type = c.getAttribute('t');
      const v = byLocal(c, 'v')[0]?.textContent ?? '';
      let value: string;
      if (type === 's') value = shared[Number(v)] ?? '';
      else if (type === 'inlineStr') value = textOf(c);
      else value = v;
      out[columnIndex(c.getAttribute('r'), i)] = value;
    });
    return Array.from(out, (v) => v ?? '');
  });
}
