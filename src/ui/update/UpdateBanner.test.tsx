import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UpdateBanner } from './UpdateBanner';
import { __resetUpdateState, needsUpdate, setUpdateApplier } from './updateState';

afterEach(() => __resetUpdateState());

describe('app updates', () => {
  it('applies a new version right away when nothing is being edited', () => {
    const apply = vi.fn();
    setUpdateApplier(apply);
    render(<UpdateBanner />);
    act(() => needsUpdate(false));
    expect(apply).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('A new version of Folio is ready.')).not.toBeInTheDocument();
  });

  it('waits while a form is open and lets you update with one tap', async () => {
    const apply = vi.fn();
    setUpdateApplier(apply);
    render(<UpdateBanner />);
    act(() => needsUpdate(true));
    expect(apply).not.toHaveBeenCalled();
    expect(screen.getByText('A new version of Folio is ready.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(apply).toHaveBeenCalledTimes(1);
  });
});
