import type { CSSProperties } from 'react';

interface Props<T extends string> {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({ label, options, value, onChange }: Props<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  // One indicator element slides to the selected segment instead of each button repainting.
  const indicator = { '--i': index, '--n': options.length } as CSSProperties;
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      <span className="segmented-indicator" aria-hidden="true" style={indicator} />
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
