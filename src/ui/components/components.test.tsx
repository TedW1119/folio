import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Delta } from './Delta';
import { SegmentedControl } from './SegmentedControl';
import { Sheet } from './Sheet';
import { TabBar } from './TabBar';
import { TOAST_MS, ToastProvider, useToast } from './Toast';

describe('components', () => {
  it('TabBar marks the current tab and switches', async () => {
    const onChange = vi.fn();
    render(<TabBar current="portfolio" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Portfolio' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('button', { name: 'Room' }));
    expect(onChange).toHaveBeenCalledWith('room');
  });

  it('SegmentedControl is a radiogroup', async () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Side" value="BUY" onChange={onChange}
      options={[{ value: 'BUY', label: 'Buy' }, { value: 'SELL', label: 'Sell' }]} />);
    expect(screen.getByRole('radio', { name: 'Buy' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Sell' }));
    expect(onChange).toHaveBeenCalledWith('SELL');
  });

  it('Sheet asks before discarding unsaved changes', async () => {
    const onClose = vi.fn();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Sheet title="New Activity" onClose={onClose} dirty><p>body</p></Sheet>);
    expect(screen.getByRole('dialog', { name: 'New Activity' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirm).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('Delta shows sign and glyph, not just color', () => {
    render(<Delta amount={-12} pct={-0.1} />);
    expect(screen.getByText('−$12.00 (−10.00%)')).toHaveClass('loss');
  });

  it('Toast offers Undo', async () => {
    const onUndo = vi.fn();
    function Trigger() {
      const toast = useToast();
      return <button type="button" onClick={() => toast('Trade deleted', onUndo)}>go</button>;
    }
    render(<ToastProvider><Trigger /></ToastProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(screen.getByRole('status')).toHaveTextContent('Trade deleted');
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalled();
  });

  it('Toast merges a second undoable toast and its Undo restores both', async () => {
    const undoA = vi.fn();
    const undoB = vi.fn();
    function Trigger() {
      const toast = useToast();
      return (
        <>
          <button type="button" onClick={() => toast('Trade deleted', undoA)}>a</button>
          <button type="button" onClick={() => toast('Deposit deleted', undoB)}>b</button>
          <button type="button" onClick={() => toast('Price updated')}>c</button>
        </>
      );
    }
    render(<ToastProvider><Trigger /></ToastProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'a' }));
    await userEvent.click(screen.getByRole('button', { name: 'b' }));
    expect(screen.getByRole('status')).toHaveTextContent('2 items deleted');
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undoA).toHaveBeenCalledTimes(1);
    expect(undoB).toHaveBeenCalledTimes(1);

    // A plain toast replaces an undoable one.
    await userEvent.click(screen.getByRole('button', { name: 'a' }));
    await userEvent.click(screen.getByRole('button', { name: 'c' }));
    expect(screen.getByRole('status')).toHaveTextContent('Price updated');
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('Toast stays up for 10 seconds', () => {
    vi.useFakeTimers();
    try {
      function Trigger() {
        const toast = useToast();
        return <button type="button" onClick={() => toast('Trade deleted', () => {})}>go</button>;
      }
      render(<ToastProvider><Trigger /></ToastProvider>);
      act(() => screen.getByRole('button', { name: 'go' }).click());
      act(() => { vi.advanceTimersByTime(TOAST_MS - 100); });
      expect(screen.getByRole('status')).toHaveTextContent('Trade deleted');
      act(() => { vi.advanceTimersByTime(200); });
      expect(screen.getByRole('status')).toHaveTextContent('');
      expect(TOAST_MS).toBe(10000);
    } finally {
      vi.useRealTimers();
    }
  });
});
