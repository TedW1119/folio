import type { ReactNode } from 'react';

/** A labeled row inside a .group. The child control must use `id`. */
export function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <>
      <div className="field">
        <label htmlFor={id}>{label}</label>
        {children}
      </div>
      {error && <div className="field-error" id={`${id}-error`} role="alert">{error}</div>}
    </>
  );
}

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="row">
      <span className="row-main">{label}</span>
      <span className="row-trailing num">{value}</span>
    </div>
  );
}
