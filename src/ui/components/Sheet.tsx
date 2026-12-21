import {
  useCallback, useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type ReactNode, type Ref,
} from 'react';
import { afterMotion, motionReduced } from '../motion';

/** Imperative handle: `close()` plays the exit animation, then calls `onClose`. No discard prompt (use it after a save). */
export interface SheetHandle { close: () => void }

interface SheetProps {
  title: string;
  /** Called after the exit animation, when the sheet should unmount. */
  onClose: () => void;
  dirty?: boolean;
  children: ReactNode;
  ref?: Ref<SheetHandle>;
}

/** Dismiss when dragged past this share of the sheet height, or flicked faster than FLICK_SPEED (px/ms). */
const DISMISS_FRACTION = 0.25;
const FLICK_SPEED = 0.5;
/** Matches the CSS close transition (280ms) with headroom; the fallback if transitionend never fires. */
const CLOSE_FALLBACK_MS = 420;
const BODY_DRAG_SLOP = 8;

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

/** Upward drags meet growing resistance and never pass ~24px. */
const rubberBand = (dy: number) => (dy >= 0 ? dy : -(24 * -dy) / (-dy + 80));

export function Sheet({ title, onClose, dirty = false, children, ref }: SheetProps) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const cancelMotion = useRef<() => void>(() => {});
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  // Drag state lives in refs so pointer and touch handlers see it synchronously.
  const drag = useRef<{ startY: number; dy: number; samples: { y: number; t: number }[] } | null>(null);

  /** Starts the exit animation; onClose runs when it ends (immediately under reduced motion). */
  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (motionReduced()) {
      onCloseRef.current();
      return;
    }
    setClosing(true);
    cancelMotion.current = afterMotion(panelRef.current, CLOSE_FALLBACK_MS, () => onCloseRef.current());
  }, []);

  /** User-initiated close: confirm discarding first, so a "no" leaves the sheet where it is. */
  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    if (dirtyRef.current && !window.confirm('Discard your changes?')) {
      setDragY(0);
      return;
    }
    close();
  }, [close]);

  useImperativeHandle(ref, () => ({ close }), [close]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestClose]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unlock = lockBodyScroll();
    const untrack = backdropRef.current ? trackVisualViewport(backdropRef.current) : () => {};
    panelRef.current?.focus();
    return () => {
      cancelMotion.current();
      untrack();
      // Runs on unmount, i.e. after the exit animation: page scroll and focus come back only once the sheet is gone.
      unlock();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const dragStart = (y: number) => {
    if (closingRef.current) return;
    drag.current = { startY: y, dy: 0, samples: [{ y, t: performance.now() }] };
    setDragging(true);
  };
  const dragMove = (y: number) => {
    const d = drag.current;
    if (!d) return;
    d.dy = y - d.startY;
    const t = performance.now();
    d.samples.push({ y, t });
    while (d.samples.length > 2 && t - d.samples[0].t > 100) d.samples.shift();
    setDragY(rubberBand(d.dy));
  };
  const dragEnd = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setDragging(false);
    const first = d.samples[0];
    const last = d.samples[d.samples.length - 1];
    // A finger that stopped before lifting isn't a flick.
    const stale = performance.now() - last.t > 100;
    const velocity = !stale && last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
    const height = panelRef.current?.offsetHeight || window.innerHeight;
    if (d.dy > height * DISMISS_FRACTION || (d.dy > 0 && velocity > FLICK_SPEED)) requestClose();
    else setDragY(0);
  };

  const gesture = useRef({ dragStart, dragMove, dragEnd });
  gesture.current = { dragStart, dragMove, dragEnd };

  // Header and grabber: pointer events (touch-action: none there, so the browser never takes the gesture).
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragStart(e.clientY);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  // Body: a downward pull that starts at scrollTop 0 drags the sheet; anything else scrolls normally.
  // Touch events with a non-passive touchmove are the only way to take the gesture from iOS scrolling.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    let start: number | null = null;
    let engaged = false;
    const onStart = (e: TouchEvent) => {
      start = body.scrollTop <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
      engaged = false;
    };
    const onMove = (e: TouchEvent) => {
      if (start === null) return;
      const y = e.touches[0].clientY;
      if (!engaged) {
        if (y - start < -BODY_DRAG_SLOP || body.scrollTop > 0) { start = null; return; }
        if (y - start < BODY_DRAG_SLOP) return;
        engaged = true;
        gesture.current.dragStart(start);
      }
      e.preventDefault();
      gesture.current.dragMove(y);
    };
    const onEnd = () => {
      if (engaged) gesture.current.dragEnd();
      start = null;
      engaged = false;
    };
    body.addEventListener('touchstart', onStart, { passive: true });
    body.addEventListener('touchmove', onMove, { passive: false });
    body.addEventListener('touchend', onEnd);
    body.addEventListener('touchcancel', onEnd);
    return () => {
      body.removeEventListener('touchstart', onStart);
      body.removeEventListener('touchmove', onMove);
      body.removeEventListener('touchend', onEnd);
      body.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  const height = panelRef.current?.offsetHeight || 0;
  const progress = height > 0 ? Math.min(1, Math.max(0, dragY) / height) : 0;
  const panelTransform = closing ? 'translateY(100%)' : dragY ? `translateY(${dragY}px)` : undefined;

  return (
    <div className={`sheet-backdrop${closing ? ' closing' : ''}`} ref={backdropRef}>
      <div className="sheet-scrim" aria-hidden="true" onClick={requestClose}
        style={!closing && progress > 0 ? { opacity: 1 - progress } : undefined} />
      <div
        className={`sheet${dragging ? ' dragging' : ''}${closing ? ' closing' : ''}`} role="dialog" aria-modal="true"
        aria-labelledby="sheet-title" tabIndex={-1} ref={panelRef}
        style={panelTransform ? { transform: panelTransform } : undefined}
      >
        <div className="sheet-header" onPointerDown={onPointerDown} onPointerMove={(e) => dragMove(e.clientY)}
          onPointerUp={dragEnd} onPointerCancel={dragEnd}>
          <div className="grabber" aria-hidden="true" />
          <div className="sheet-bar">
            <button type="button" className="nav-action" onClick={requestClose}>Cancel</button>
            <h2 id="sheet-title" className="sheet-title">{title}</h2>
            <span />
          </div>
        </div>
        <div className="sheet-body" ref={bodyRef}>{children}</div>
      </div>
    </div>
  );
}
