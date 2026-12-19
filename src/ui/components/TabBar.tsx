import type { ComponentType } from 'react';
import {
  IconActivity, IconActivityFilled, IconPortfolio, IconPortfolioFilled, IconRoom, IconRoomFilled, IconSettings, IconSettingsFilled,
} from './Icons';

export type TabId = 'portfolio' | 'activity' | 'room' | 'settings';

const TABS: { id: TabId; label: string; Icon: ComponentType; Selected: ComponentType }[] = [
  { id: 'portfolio', label: 'Portfolio', Icon: IconPortfolio, Selected: IconPortfolioFilled },
  { id: 'activity', label: 'Activity', Icon: IconActivity, Selected: IconActivityFilled },
  { id: 'room', label: 'Room', Icon: IconRoom, Selected: IconRoomFilled },
  { id: 'settings', label: 'Settings', Icon: IconSettings, Selected: IconSettingsFilled },
];

export function TabBar({ current, onChange }: { current: TabId; onChange: (tab: TabId) => void }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map(({ id, label, Icon, Selected }) => (
        <button key={id} type="button" className="tab" aria-current={current === id ? 'page' : undefined} onClick={() => onChange(id)}>
          {current === id ? <Selected /> : <Icon />}
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
