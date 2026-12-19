export function ProgressBar({ value, max, label, tone }: { value: number; max: number; label: string; tone?: 'loss' | 'warn' }) {
  const clamped = Math.min(Math.max(value, 0), Math.max(max, 0));
  const pct = max > 0 ? (clamped / max) * 100 : 0;
  return (
    <div className={`progress${tone ? ` progress-${tone}` : ''}`} role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(clamped)}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}
