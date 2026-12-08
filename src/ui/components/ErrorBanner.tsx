import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { db } from '../../db/db';

export type ReportError = (err: unknown) => void;

let listener: ((message: string) => void) | null = null;
let pending: string | null = null;

const messageOf = (err: unknown): string => {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) return String((err as { message: unknown }).message);
  return err === undefined ? '' : String(err);
};

/** Shows the app-wide error banner. Safe to call outside React (e.g. from unhandledrejection). */
export const reportError: ReportError = (err) => {
  console.error(err);
  const message = messageOf(err);
  if (listener) listener(message);
  else pending = message;
};

const ErrorBannerContext = createContext<ReportError>(reportError);

export const useErrorBanner = (): { report: ReportError } => ({ report: useContext(ErrorBannerContext) });

const isClosedError = (err: unknown) => (err as { name?: string } | null)?.name === 'DatabaseClosedError';

/** Runs a write. If IndexedDB was closed under us (Safari does this), reopens once and retries. */
export async function withReopen<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (!isClosedError(err)) throw err;
    await db.open();
    return await fn();
  }
}

/** Runs a write and reports failures to the banner. Resolves true on success. Never rejects. */
export async function safeWrite(fn: () => Promise<unknown>, report: ReportError = reportError): Promise<boolean> {
  try {
    await withReopen(fn);
    return true;
  } catch (err) {
    report(err);
    return false;
  }
}

/**
 * `run(fn)` performs a write through `safeWrite`. `busy` is true while it's in flight, and further calls
 * are ignored until it finishes, so a double tap can't submit twice.
 */
export function useRun() {
  const { report } = useErrorBanner();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn: () => Promise<unknown>): Promise<boolean> => {
      if (busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);
      try {
        return await safeWrite(fn, report);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [report],
  );
  return { run, busy };
}

export function ErrorBannerProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    listener = setMessage;
    if (pending !== null) {
      setMessage(pending);
      pending = null;
    }
    return () => {
      if (listener === setMessage) listener = null;
    };
  }, []);

  const report = useCallback<ReportError>((err) => reportError(err), []);

  return (
    <ErrorBannerContext.Provider value={report}>
      {children}
      {message !== null && (
        <div className="error-banner" role="alert">
          <span className="row-main">
            <strong>Couldn’t save.</strong> {message && `${message.replace(/\.?$/, '.')} `}Close and reopen Folio and try again.
          </span>
          <button type="button" className="btn btn-plain" onClick={() => setMessage(null)}>Dismiss</button>
        </div>
      )}
    </ErrorBannerContext.Provider>
  );
}
