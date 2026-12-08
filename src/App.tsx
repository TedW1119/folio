import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { todayIso } from './domain/dates';
import { ErrorBannerProvider } from './ui/components/ErrorBanner';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { TabBar, type TabId } from './ui/components/TabBar';
import { ToastProvider } from './ui/components/Toast';
import { EntrySheet } from './ui/entry/EntrySheet';
import type { EntryTarget } from './ui/entry/types';
import { ActivityScreen } from './ui/screens/ActivityScreen';
import { PortfolioScreen } from './ui/screens/PortfolioScreen';
import { RoomScreen } from './ui/screens/RoomScreen';
import { SettingsScreen } from './ui/screens/SettingsScreen';
import type { ScreenProps } from './ui/screens/types';
import { useAppData } from './ui/useAppData';

export default function App() {
  return (
    <ErrorBoundary>
      <ErrorBannerProvider>
        <ToastProvider>
          <Shell />
        </ToastProvider>
      </ErrorBannerProvider>
    </ErrorBoundary>
  );
}

const TABS: TabId[] = ['portfolio', 'activity', 'room', 'settings'];

function Shell() {
  const [tab, setTab] = useState<TabId>('portfolio');
  const [entry, setEntry] = useState<EntryTarget | null>(null);
  const data = useAppData();
  const tabRef = useRef(tab);
  const scrollByTab = useRef<Partial<Record<TabId, number>>>({});
  const [today, setToday] = useState(todayIso);

  // A home-screen app can sit in the background for days; refresh "today" whenever it comes back.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setToday(todayIso());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // Every screen stays mounted (hidden when inactive) so filters and an open holding survive a tab switch.
  const goTo = useCallback((next: TabId) => {
    if (next === tabRef.current) return;
    scrollByTab.current[tabRef.current] = window.scrollY;
    tabRef.current = next;
    setTab(next);
  }, []);

  useLayoutEffect(() => {
    window.scrollTo(0, scrollByTab.current[tab] ?? 0);
  }, [tab]);

  const props: ScreenProps = { data, openEntry: setEntry, goTo, today };
  const screens: Record<TabId, typeof PortfolioScreen> = {
    portfolio: PortfolioScreen, activity: ActivityScreen, room: RoomScreen, settings: SettingsScreen,
  };

  return (
    <div className="app">
      {data.loaded && (
        <main>
          {TABS.map((id) => {
            const Screen = screens[id];
            return <div key={id} hidden={tab !== id}><Screen {...props} /></div>;
          })}
        </main>
      )}
      <TabBar current={tab} onChange={goTo} />
      {entry && data.loaded && <EntrySheet target={entry} data={data} onClose={() => setEntry(null)} />}
    </div>
  );
}
