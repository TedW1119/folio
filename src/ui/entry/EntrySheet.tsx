import { Sheet } from '../components/Sheet';
import type { AppDataView } from '../useAppData';
import type { EntryTarget } from './types';

export function EntrySheet({ onClose }: { target: EntryTarget; data: AppDataView; onClose: () => void }) {
  return <Sheet title="New Activity" onClose={onClose}><p>Coming soon</p></Sheet>;
}
