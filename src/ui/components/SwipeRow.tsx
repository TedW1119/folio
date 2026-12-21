import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';

export interface SwipeAction {
  label: string;
  tone: 'edit' | 'delete';
  onAction: () => void;
}

const ACTION_WIDTH = 80;
const DRAG_THRESHOLD = 8;

// Only one row shows its actions at a time, like iOS lists.
let openRow: { id: string; close: () => void } | null = null;
const closeOthers = (id: string) => {
  if (openRow && openRow.id !== id) openRow.close();
  if (openRow?.id !== id) openRow = null;
};
const release = (id: string) => {
  if (openRow?.id === id) openRow = null;
};

/** A tappable row that reveals actions on a left swipe. Every action is also reachable by tapping (opens the editor). */
export function SwipeRow({ actions, onTap, fresh = false, children }: {
  actions: SwipeAction[]; onTap: () => void; /** Briefly highlights a just-saved row. */ fresh?: boolean; children: ReactNode;
}) {
  const width = actions.length * ACTION_WIDTH;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startX = useRef<number | null>(null);
  const startOffset = useRef(0);
  const moved = useRef(false);
  const id = useId();
  const isOpen = offset !== 0 && !dragging;

  const settle = (next: number) => {
    setOffset(next);
    if (next === 0) release(id);
    else {
      closeOthers(id);
      openRow = { id, close: () => setOffset(0) };
    }
  };

  // Scrolling the list closes an open row.
  useEffect(() => {
    if (!isOpen) return;
    const onScroll = () => settle(0);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  });
  useEffect(() => () => release(id), [id]);

  const down = (e: PointerEvent) => {
    startX.current = e.clientX;
    startOffset.current = offset;
    moved.current = false;
  };
  const move = (e: PointerEvent) => {
    if (startX.current === null) return;
    const dx = e.clientX - startX.current;
    if (!moved.current && Math.abs(dx) > DRAG_THRESHOLD) {
      moved.current = true;
      setDragging(true);
      closeOthers(id);
    }
    if (moved.current) setOffset(Math.min(0, Math.max(-width, startOffset.current + dx)));
  };
  const up = () => {
    if (startX.current === null) return;
    startX.current = null;
    setDragging(false);
    if (moved.current) settle(offset < -width / 2 ? -width : 0);
  };
  const click = () => {
    if (moved.current) {
      moved.current = false;
      return;
    }
    if (offset !== 0) {
      settle(0);
      return;
    }
    onTap();
  };

  return (
    <div className="swipe">
      {/* Hidden while closed so the action colors can't bleed through the tile's rounded edge. */}
      <div className="swipe-actions" aria-hidden="true" style={offset === 0 && !dragging ? { visibility: 'hidden' } : undefined}>
        {actions.map((a) => (
          <button key={a.label} type="button" tabIndex={-1} className={`swipe-${a.tone}`} onClick={() => { settle(0); a.onAction(); }}>
            {a.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`row row-button swipe-content${dragging ? ' dragging' : ''}${fresh ? ' fresh' : ''}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click}
      >
        {children}
      </button>
    </div>
  );
}
