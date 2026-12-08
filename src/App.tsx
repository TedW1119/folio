import { useEffect, useState } from 'react';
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

function Shell() {
  const [tab, setTab] = useState<TabId>('portfolio');
  const [entry, setEntry] = useState<EntryTarget | null>(null);
  const data = useAppData();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  const props: ScreenProps = { data, openEntry: setEntry, goTo: setTab };

  return (
    <div className="app">
      {data.loaded && (
        <main>
          {tab === 'portfolio' && <PortfolioScreen {...props} />}
          {tab === 'activity' && <ActivityScreen {...props} />}
          {tab === 'room' && <RoomScreen {...props} />}
          {tab === 'settings' && <SettingsScreen {...props} />}
        </main>
      )}
      <TabBar current={tab} onChange={setTab} />
      {entry && data.loaded && <EntrySheet target={entry} data={data} onClose={() => setEntry(null)} />}
    </div>
  );
}
