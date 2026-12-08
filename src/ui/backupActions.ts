import { exportAll, markBackedUp } from '../db/repo';
import { serializeBackup } from '../domain/backup';
import { todayIso } from '../domain/dates';

/** Exports via the iOS share sheet when available, else a file download. Returns false if the user cancelled. */
export async function exportBackupFile(): Promise<boolean> {
  const text = serializeBackup(await exportAll());
  const name = `folio-backup-${todayIso()}.json`;
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Folio backup' });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
      throw e;
    }
  } else {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  await markBackedUp();
  return true;
}

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Couldn’t read the file.'));
    reader.readAsText(file);
  });
}
