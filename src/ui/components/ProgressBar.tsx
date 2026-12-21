import { useEffect, useRef, useState } from 'react';

/**
 * The fill grows from 0 the first time the bar is actually on screen (the Room tab is mounted hidden),
 * then transitions between values (CSS, 600ms). Values for assistive tech are never delayed.
 */
function useRevealed<T extends Element>() {
  const ref = useRef<T>(null);
  const [revealed, setRevealed] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (revealed || !ref.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setRevealed(true);
        io.disconnect();
      }
    });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [revealed]);
  return [ref, revealed] as const;
}

export function ProgressBar({ value, max, label, tone }: { value: number; max: number; label: string; tone?: 'loss' | 'warn' }) {
  const clamped = Math.min(Math.max(value, 0), Math.max(max, 0));
  const pct = max > 0 ? (clamped / max) * 100 : 0;
  const [ref, revealed] = useRevealed<HTMLDivElement>();
  return (
    <div ref={ref} className={`progress${tone ? ` progress-${tone}` : ''}`} role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(clamped)}>
      <div style={{ width: `${revealed ? pct : 0}%` }} />
    </div>
  );
}
