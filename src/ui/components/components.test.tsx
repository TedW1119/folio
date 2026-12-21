import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Delta } from './Delta';
import { Money, splitMoney } from './Money';
import { ProgressBar } from './ProgressBar';
import { SegmentedControl } from './SegmentedControl';
import { Sheet, type SheetHandle } from './Sheet';
import { SwipeRow } from './SwipeRow';
import { TabBar } from './TabBar';
import { TOAST_MS, ToastProvider, useToast } from './Toast';

/** Pretends the browser reports motion preferences (jsdom has no matchMedia, which the app treats as reduced). */
function mockMotion(reduced: boolean) {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes('reduce'), media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  return () => { window.matchMedia = original; };
}

function SheetOpener({ dirty = false }: { dirty?: boolean }) {
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState(0);
  const sheet = useRef<SheetHandle>(null);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open</button>
      <output>closed {closed}</output>
      {open && (
        <Sheet ref={sheet} title="Edit" dirty={dirty} onClose={() => { setOpen(false); setClosed((n) => n + 1); }}>
          <button type="button" onClick={() => sheet.current?.close()}>Save</button>
        </Sheet>
      )}
    </>
  );
}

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

  it('Delta shows a sign, not just color', () => {
    render(<Delta amount={-12} pct={-0.1} />);
    expect(screen.getByText('−$12.00 (−10.00%)')).toHaveClass('loss');
  });

  it('Money splits cents for display but reads as one amount', () => {
    expect(splitMoney('US$48,210.55')).toEqual({ whole: 'US$48,210', cents: '.55' });
    expect(splitMoney('-$3.10')).toEqual({ whole: '-$3', cents: '.10' });
    const { container } = render(<Money amount={-48210.55} currency="USD" />);
    // The full amount is the only thing assistive tech sees; the split figure is aria-hidden.
    expect(screen.getByText('-US$48,210.55')).toHaveClass('visually-hidden');
    const visual = container.querySelector('[aria-hidden="true"]');
    expect(visual).toHaveTextContent('−US$48,210.55');
    expect(visual?.querySelector('.money-cents')).toHaveTextContent('.55');
  });

  it('ProgressBar marks over-contribution', () => {
    render(<ProgressBar label="TFSA" value={12000} max={10000} tone="loss" />);
    const bar = screen.getByRole('progressbar', { name: 'TFSA' });
    expect(bar).toHaveAttribute('aria-valuenow', '10000');
    expect(bar).toHaveClass('progress-loss');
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

  it('Sheet locks page scroll and returns focus to the opener on close', async () => {
    function Opener() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Open</button>
          {open && <Sheet title="Edit" onClose={() => setOpen(false)}><p>body</p></Sheet>}
        </>
      );
    }
    render(<Opener />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(document.body.style.position).toBe('fixed');
    expect(screen.getByRole('dialog', { name: 'Edit' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(document.body.style.position).toBe('');
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });

  it('Sheet plays its exit animation before onClose, then unmounts and restores scroll and focus', async () => {
    const restore = mockMotion(false);
    try {
      render(<SheetOpener />);
      await userEvent.click(screen.getByRole('button', { name: 'Open' }));
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      const dialog = screen.getByRole('dialog', { name: 'Edit' });
      expect(dialog).toHaveClass('closing');
      expect(screen.getByText('closed 0')).toBeInTheDocument();
      // Scroll stays locked until the sheet is gone.
      expect(document.body.style.position).toBe('fixed');
      fireEvent.transitionEnd(dialog);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('closed 1')).toBeInTheDocument();
      expect(document.body.style.position).toBe('');
      expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    } finally {
      restore();
    }
  });

  it('Sheet close() after a save animates out and unmounts even without a transitionend', async () => {
    const restore = mockMotion(false);
    try {
      render(<SheetOpener dirty />);
      await userEvent.click(screen.getByRole('button', { name: 'Open' }));
      const confirm = vi.spyOn(window, 'confirm');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      // Saving closes without asking to discard.
      expect(confirm).not.toHaveBeenCalled();
      confirm.mockRestore();
      expect(screen.getByRole('dialog')).toHaveClass('closing');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(screen.getByText('closed 1')).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it('Sheet keeps open with no exit animation when discarding is declined', async () => {
    const restore = mockMotion(false);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      render(<SheetOpener dirty />);
      await userEvent.click(screen.getByRole('button', { name: 'Open' }));
      await userEvent.keyboard('{Escape}');
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('dialog')).not.toHaveClass('closing');
      confirm.mockReturnValue(true);
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.getByRole('dialog')).toHaveClass('closing');
    } finally {
      confirm.mockRestore();
      restore();
    }
  });

  it('Sheet closes immediately under reduced motion', async () => {
    const restore = mockMotion(true);
    try {
      render(<SheetOpener />);
      await userEvent.click(screen.getByRole('button', { name: 'Open' }));
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('closed 1')).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it('Sheet dismisses when dragged down past a quarter of its height, and springs back otherwise', async () => {
    render(<SheetOpener />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const header = screen.getByRole('dialog').querySelector('.sheet-header')!;
    // A slow drag: 40px over 400ms (0.1px/ms) is neither far enough nor a flick.
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    fireEvent.pointerDown(header, { clientY: 100 });
    now = 400;
    fireEvent.pointerMove(header, { clientY: 140 });
    expect(screen.getByRole('dialog').style.transform).toBe('translateY(40px)');
    fireEvent.pointerUp(header, { clientY: 140 });
    expect(screen.getByRole('dialog').style.transform).toBe('');
    // jsdom has no layout, so the sheet height falls back to the window height (768px); 300px is past 25%.
    fireEvent.pointerDown(header, { clientY: 100 });
    fireEvent.pointerMove(header, { clientY: 400 });
    fireEvent.pointerUp(header, { clientY: 400 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    clock.mockRestore();
  });

  it('Sheet dismisses on a short downward flick', async () => {
    render(<SheetOpener />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const header = screen.getByRole('dialog').querySelector('.sheet-header')!;
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    try {
      fireEvent.pointerDown(header, { clientY: 100 });
      now = 40;
      fireEvent.pointerMove(header, { clientY: 140 }); // 1px/ms
      fireEvent.pointerUp(header, { clientY: 140 });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      clock.mockRestore();
    }
  });

  it('Money counts up visually but gives screen readers the final amount at once', () => {
    const restore = mockMotion(false);
    try {
      const { container } = render(<Money amount={1800} countUp />);
      expect(screen.getByText('$1,800.00')).toHaveClass('visually-hidden');
      expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('$0.00');
    } finally {
      restore();
    }
  });

  it('Sheet tracks the visual viewport so it sits above the keyboard', () => {
    const vv = Object.assign(new EventTarget(), { height: 400, offsetTop: 0 });
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    try {
      render(<Sheet title="Edit" onClose={() => {}}><p>body</p></Sheet>);
      const backdrop = screen.getByRole('dialog').parentElement!;
      expect(backdrop.style.getPropertyValue('--vv-height')).toBe('400px');
      expect(backdrop.style.getPropertyValue('--vv-bottom')).toBe(`${window.innerHeight - 400}px`);
      act(() => {
        vv.height = 700;
        vv.dispatchEvent(new Event('resize'));
      });
      expect(backdrop.style.getPropertyValue('--vv-height')).toBe('700px');
    } finally {
      if (original) Object.defineProperty(window, 'visualViewport', original);
      else delete (window as { visualViewport?: unknown }).visualViewport;
    }
  });

  it('SwipeRow keeps only one row open and closes on scroll', () => {
    const actions = [{ label: 'Delete', tone: 'delete' as const, onAction: () => {} }];
    render(
      <>
        <SwipeRow actions={actions} onTap={() => {}}>first</SwipeRow>
        <SwipeRow actions={actions} onTap={() => {}}>second</SwipeRow>
      </>,
    );
    const first = screen.getByText('first');
    const second = screen.getByText('second');
    const swipe = (el: HTMLElement) => {
      fireEvent.pointerDown(el, { clientX: 300 });
      fireEvent.pointerMove(el, { clientX: 200 });
      fireEvent.pointerUp(el, { clientX: 200 });
    };
    swipe(first);
    expect(first.style.transform).toBe('translateX(-80px)');
    swipe(second);
    expect(second.style.transform).toBe('translateX(-80px)');
    expect(first.style.transform).toBe('translateX(0px)');
    act(() => { window.dispatchEvent(new Event('scroll')); });
    expect(second.style.transform).toBe('translateX(0px)');
  });
});
