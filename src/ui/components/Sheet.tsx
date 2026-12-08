import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

interface SheetProps {
  title: string;
  onClose: () => void;
  dirty?: boolean;
  children: ReactNode;
}

const DISMISS_DISTANCE = 120;

export function Sheet({ title, onClose, dirty = false, children }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const startY = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);

  const requestClose = () => {
    if (dirty && !window.confirm('Discard your changes?')) {
      setDragY(0);
      return;
    }
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    startY.current = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (startY.current === null) return;
    setDragY(Math.max(0, e.clientY - startY.current));
  };
  const onPointerUp = () => {
    if (startY.current === null) return;
    startY.current = null;
    if (dragY > DISMISS_DISTANCE) requestClose();
    else setDragY(0);
  };

  return (
    <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }}>
      <div
        className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabIndex={-1} ref={panelRef}
        style={dragY ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        <div className="sheet-header" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <div className="grabber" aria-hidden="true" />
          <div className="sheet-bar">
            <button type="button" className="nav-action" onClick={requestClose}>Cancel</button>
            <h2 id="sheet-title" className="sheet-title">{title}</h2>
            <span />
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
