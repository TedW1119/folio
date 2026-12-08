import { useCallback } from 'react';
import { exportAll, markBackedUp } from '../db/repo';
import { serializeBackup } from '../domain/backup';
import { todayIso } from '../domain/dates';
import { safeWrite, useErrorBanner } from './components/ErrorBanner';
import { useToast } from './components/Toast';

/**
 * Exports via the iOS share sheet when available, else a file download. Returns false if the user cancelled.
 * Doesn't record the backup; callers do that with markBackedUp so a failed write is reported separately.
 */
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
  return true;
}

/** Export button handler shared by Portfolio and Settings. */
export function useExportBackup(): () => Promise<void> {
  const toast = useToast();
  const { report } = useErrorBanner();
  return useCallback(async () => {
    let exported: boolean;
    try {
      exported = await exportBackupFile();
    } catch (e) {
      toast(`Couldn’t export: ${(e as Error).message}`);
      return;
    }
    if (exported && (await safeWrite(() => markBackedUp(), report))) toast('Backup exported');
  }, [toast, report]);
}

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Couldn’t read the file.'));
    reader.readAsText(file);
  });
}
