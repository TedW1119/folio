import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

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

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const show = useCallback<ShowToast>((message, options) => {
    const { onUndo, action } = typeof options === 'function' ? { onUndo: options, action: undefined } : (options ?? {});
    const id = ++nextId.current;
    setToast((prev) => {
      // A second delete while the first can still be undone: one toast whose Undo restores everything.
      if (onUndo && prev && prev.undos.length > 0) {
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
          <div className="toast" key={toast.id}>
            <span>{toast.message}</span>
            {toast.undos.length > 0 && (
              <button type="button" onClick={() => { for (const undo of toast.undos) undo(); setToast(null); }}>Undo</button>
            )}
            {toast.action && (
              <button type="button" onClick={() => { toast.action?.onAction(); setToast(null); }}>{toast.action.label}</button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = (): ShowToast => useContext(ToastContext);
