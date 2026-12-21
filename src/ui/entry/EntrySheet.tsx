import { useRef, useState } from 'react';
import { Empty } from '../components/Empty';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet, type SheetHandle } from '../components/Sheet';
import type { AppDataView } from '../useAppData';
import { CashForm } from './CashForm';
import { TradeForm } from './TradeForm';
import type { EntryTarget } from './types';

export function EntrySheet({ target, data, onClose }: { target: EntryTarget; data: AppDataView; onClose: () => void }) {
  const sheet = useRef<SheetHandle>(null);
  const done = () => sheet.current?.close();
  const [mode, setMode] = useState<'trade' | 'cash'>(target.kind === 'cash' ? 'cash' : 'trade');
  const [dirty, setDirty] = useState(false);
  const switchMode = (next: 'trade' | 'cash') => {
    if (next === mode) return;
    if (dirty && !window.confirm('Discard your changes?')) return;
    setMode(next);
    setDirty(false);
  };
  const title = target.kind === 'new' ? 'New Activity' : target.kind === 'trade' ? 'Edit Trade' : 'Edit Cash Flow';

  return (
    <Sheet ref={sheet} title={title} onClose={onClose} dirty={dirty}>
      {data.accounts.length === 0 ? (
        <Empty title="No accounts yet" body="Add an account in Settings first." />
      ) : (
        <>
          {target.kind === 'new' && (
            <div className="sheet-section">
              <SegmentedControl label="Activity type" value={mode} onChange={switchMode}
                options={[{ value: 'trade', label: 'Trade' }, { value: 'cash', label: 'Cash' }]} />
            </div>
          )}
          {mode === 'trade' ? (
            <TradeForm trade={target.kind === 'trade' ? target.trade : undefined} data={data} onDirtyChange={setDirty} onDone={done} />
          ) : (
            <CashForm flow={target.kind === 'cash' ? target.flow : undefined} data={data} onDirtyChange={setDirty} onDone={done} />
          )}
        </>
      )}
    </Sheet>
  );
}
