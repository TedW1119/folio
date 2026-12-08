import type { ComponentType } from 'react';
import { IconActivity, IconPortfolio, IconRoom, IconSettings } from './Icons';

export type TabId = 'portfolio' | 'activity' | 'room' | 'settings';

const TABS: { id: TabId; label: string; Icon: ComponentType }[] = [
  { id: 'portfolio', label: 'Portfolio', Icon: IconPortfolio },
  { id: 'activity', label: 'Activity', Icon: IconActivity },
  { id: 'room', label: 'Room', Icon: IconRoom },
  { id: 'settings', label: 'Settings', Icon: IconSettings },
];

export function TabBar({ current, onChange }: { current: TabId; onChange: (tab: TabId) => void }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map(({ id, label, Icon }) => (
        <button key={id} type="button" className="tab" aria-current={current === id ? 'page' : undefined} onClick={() => onChange(id)}>
          <Icon />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
