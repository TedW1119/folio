import { useRef, useState, type PointerEvent, type ReactNode } from 'react';

export interface SwipeAction {
  label: string;
  tone: 'edit' | 'delete';
  onAction: () => void;
}

const ACTION_WIDTH = 80;
const DRAG_THRESHOLD = 8;

/** A tappable row that reveals actions on a left swipe. Every action is also reachable by tapping (opens the editor). */
export function SwipeRow({ actions, onTap, children }: { actions: SwipeAction[]; onTap: () => void; children: ReactNode }) {
  const width = actions.length * ACTION_WIDTH;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startX = useRef<number | null>(null);
  const startOffset = useRef(0);
  const moved = useRef(false);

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
    }
    if (moved.current) setOffset(Math.min(0, Math.max(-width, startOffset.current + dx)));
  };
  const up = () => {
    if (startX.current === null) return;
    startX.current = null;
    setDragging(false);
    if (moved.current) setOffset((o) => (o < -width / 2 ? -width : 0));
  };
  const click = () => {
    if (moved.current) {
      moved.current = false;
      return;
    }
    if (offset !== 0) {
      setOffset(0);
      return;
    }
    onTap();
  };

  return (
    <div className="swipe">
      <div className="swipe-actions" aria-hidden="true">
        {actions.map((a) => (
          <button key={a.label} type="button" tabIndex={-1} className={`swipe-${a.tone}`} onClick={() => { setOffset(0); a.onAction(); }}>
            {a.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`row row-button swipe-content${dragging ? ' dragging' : ''}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click}
      >
        {children}
      </button>
    </div>
  );
}
