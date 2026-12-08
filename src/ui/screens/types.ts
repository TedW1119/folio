import type { TabId } from '../components/TabBar';
import type { EntryTarget } from '../entry/types';
import type { AppDataView } from '../useAppData';

export interface ScreenProps {
  data: AppDataView;
  openEntry: (target: EntryTarget) => void;
  goTo: (tab: TabId) => void;
}
