import { useCallback } from 'react';
import { exportAll, markBackedUp } from '../db/repo';
import { serializeBackup } from '../domain/backup';
import { todayIso } from '../domain/dates';
import { safeWrite, useErrorBanner } from './components/ErrorBanner';
import { useToast } from './components/Toast';

const SHARE_TITLE = 'Folio backup';

export type ExportResult =
  | { kind: 'done' }
  | { kind: 'cancelled' }
  /** iOS refused the share sheet because the user gesture expired during async work; share again from a tap. */
  | { kind: 'needsTap'; file: File };

/**
 * Exports via the iOS share sheet when available, else a file download.
 * Doesn't record the backup; callers do that with markBackedUp so a failed write is reported separately.
 */
export async function exportBackupFile(): Promise<ExportResult> {
  const text = serializeBackup(await exportAll());
  const name = `folio-backup-${todayIso()}.json`;
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: SHARE_TITLE });
    } catch (e) {
      const errName = (e as Error).name;
      if (errName === 'AbortError') return { kind: 'cancelled' };
      if (errName === 'NotAllowedError') return { kind: 'needsTap', file };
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
  return { kind: 'done' };
}

/** Export button handler shared by Portfolio and Settings. */
export function useExportBackup(): () => Promise<void> {
  const toast = useToast();
  const { report } = useErrorBanner();
  return useCallback(async () => {
    const failed = (e: unknown) => toast(`Couldn’t export: ${(e as Error).message}`);
    const finish = async () => {
      if (await safeWrite(() => markBackedUp(), report)) toast('Backup exported');
    };
    let result: ExportResult;
    try {
      result = await exportBackupFile();
    } catch (e) {
      failed(e);
      return;
    }
    if (result.kind === 'done') await finish();
    if (result.kind === 'needsTap') {
      const { file } = result;
      toast('Your backup is ready.', {
        action: {
          label: 'Share Backup',
          // Called directly from the tap so iOS treats it as user-initiated.
          onAction: () => {
            navigator.share({ files: [file], title: SHARE_TITLE }).then(
              () => void finish(),
              (e: Error) => { if (e.name !== 'AbortError') failed(e); },
            );
          },
        },
      });
    }
  }, [toast, report]);
}

export function readFileBytes(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('Couldn’t read the file.'));
    reader.readAsArrayBuffer(file);
  });
}

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Couldn’t read the file.'));
    reader.readAsText(file);
  });
}
