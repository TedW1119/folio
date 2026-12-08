import type { ReactNode } from 'react';

export function NavBar({ title, leading, trailing }: { title: string; leading?: ReactNode; trailing?: ReactNode }) {
  return (
    <header className="nav">
      {leading && <div className="nav-leading">{leading}</div>}
      <div className="nav-row">
        <h1 className="large-title">{title}</h1>
        {trailing}
      </div>
    </header>
  );
}
