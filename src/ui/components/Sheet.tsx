import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

interface SheetProps {
  title: string;
  onClose: () => void;
  dirty?: boolean;
  children: ReactNode;
}

const DISMISS_DISTANCE = 120;

/** Locks page scroll behind the sheet. position:fixed is the only lock iOS Safari respects. */
function lockBodyScroll(): () => void {
  const body = document.body.style;
  const y = window.scrollY;
  const previous = { position: body.position, top: body.top, width: body.width, overflow: body.overflow };
  body.position = 'fixed';
  body.top = `-${y}px`;
  body.width = '100%';
  body.overflow = 'hidden';
  return () => {
    Object.assign(body, previous);
    window.scrollTo(0, y);
  };
}

/** Keeps the sheet above the iOS keyboard by tracking the visual viewport (no-op where unsupported). */
function trackVisualViewport(el: HTMLElement): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const update = () => {
    const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    el.style.setProperty('--vv-bottom', `${covered}px`);
    el.style.setProperty('--vv-height', `${vv.height}px`);
  };
  update();
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  return () => {
    vv.removeEventListener('resize', update);
    vv.removeEventListener('scroll', update);
  };
}

export function Sheet({ title, onClose, dirty = false, children }: SheetProps) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const startY = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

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
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unlock = lockBodyScroll();
    const untrack = backdropRef.current ? trackVisualViewport(backdropRef.current) : () => {};
    panelRef.current?.focus();
    return () => {
      untrack();
      unlock();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    startY.current = e.clientY;
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (startY.current === null) return;
    setDragY(Math.max(0, e.clientY - startY.current));
  };
  const onPointerUp = () => {
    if (startY.current === null) return;
    startY.current = null;
    setDragging(false);
    if (dragY > DISMISS_DISTANCE) requestClose();
    else setDragY(0);
  };

  return (
    <div className="sheet-backdrop" ref={backdropRef} onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }}>
      <div
        className={`sheet${dragging ? ' dragging' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabIndex={-1} ref={panelRef}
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
