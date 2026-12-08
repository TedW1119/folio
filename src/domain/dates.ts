const pad = (n: number) => String(n).padStart(2, '0');

export const yearOf = (iso: string): number => Number(iso.slice(0, 4));

export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function nowLocalDateTime(now: Date = new Date()): string {
  return `${todayIso(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export const monthKey = (iso: string): string => iso.slice(0, 7);

/** Parses a local "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" string without timezone shifts. */
function parseLocal(iso: string): Date {
  const [datePart, timePart] = iso.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = (timePart ?? '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

const monthFmt = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric' });
const dateFmt = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' });

export const formatMonth = (key: string): string => monthFmt.format(parseLocal(`${key}-01`));
export const formatDate = (iso: string): string => dateFmt.format(parseLocal(iso));
export const formatShortDate = (iso: string): string => shortFmt.format(parseLocal(iso));
/** For real instants such as `updatedAt` / `lastBackupAt` (ISO with timezone). */
export const formatInstant = (iso: string): string => dateFmt.format(new Date(iso));
