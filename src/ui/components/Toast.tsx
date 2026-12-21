import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { motionReduced } from '../motion';

export interface ToastAction { label: string; onAction: () => void }
export interface ToastOptions { onUndo?: () => void; action?: ToastAction }
/** `toast(message, onUndo)` or `toast(message, { onUndo, action })`. */
export type ShowToast = (message: string, options?: (() => void) | ToastOptions) => void;
interface ToastState { id: number; message: string; undos: (() => void)[]; action?: ToastAction }

const ToastContext = createContext<ShowToast>(() => {});
export const TOAST_MS = 10000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const nextId = useRef(0);
  // The toast playing its exit animation, if any. It is removed when the animation ends (or 300ms, whichever first).
  const [leavingId, setLeavingId] = useState<number | null>(null);
  const leavingRef = useRef<number | null>(null);
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const dismiss = useCallback(() => {
    if (motionReduced()) {
      setToast(null);
      return;
    }
    const t = toastRef.current;
    if (!t) return;
    leavingRef.current = t.id;
    setLeavingId(t.id);
  }, []);
  const remove = useCallback((id: number) => {
    if (leavingRef.current !== id) return;
    leavingRef.current = null;
    setLeavingId(null);
    setToast((t) => (t?.id === id ? null : t));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(dismiss, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);

  useEffect(() => {
    if (leavingId === null) return;
    const timer = setTimeout(() => remove(leavingId), 300);
    return () => clearTimeout(timer);
  }, [leavingId, remove]);

  const show = useCallback<ShowToast>((message, options) => {
    const { onUndo, action } = typeof options === 'function' ? { onUndo: options, action: undefined } : (options ?? {});
    const id = ++nextId.current;
    // A toast on its way out is replaced, never merged into.
    const wasLeaving = leavingRef.current !== null;
    leavingRef.current = null;
    setLeavingId(null);
    setToast((prev) => {
      // A second delete while the first can still be undone: one toast whose Undo restores everything.
      if (onUndo && prev && !wasLeaving && prev.undos.length > 0) {
        const undos = [...prev.undos, onUndo];
        return { id, message: `${undos.length} items deleted`, undos };
      }
      return { id, message, undos: onUndo ? [onUndo] : [], action };
    });
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite">
        {toast && (
          <div className={`toast${leavingId === toast.id ? ' leaving' : ''}`} key={toast.id}
            onAnimationEnd={(e) => { if (e.target === e.currentTarget && leavingId === toast.id) remove(toast.id); }}>
            <span>{toast.message}</span>
            {toast.undos.length > 0 && (
              <button type="button" onClick={() => { for (const undo of toast.undos) undo(); dismiss(); }}>Undo</button>
            )}
            {toast.action && (
              <button type="button" onClick={() => { toast.action?.onAction(); dismiss(); }}>{toast.action.label}</button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = (): ShowToast => useContext(ToastContext);
