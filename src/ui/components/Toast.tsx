import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

type ShowToast = (message: string, onUndo?: () => void) => void;
interface ToastState { id: number; message: string; onUndo?: () => void }

const ToastContext = createContext<ShowToast>(() => {});
const TOAST_MS = 5000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const show = useCallback<ShowToast>((message, onUndo) => setToast({ id: Date.now(), message, onUndo }), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite">
        {toast && (
          <div className="toast" key={toast.id}>
            <span>{toast.message}</span>
            {toast.onUndo && (
              <button type="button" onClick={() => { toast.onUndo?.(); setToast(null); }}>Undo</button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = (): ShowToast => useContext(ToastContext);
