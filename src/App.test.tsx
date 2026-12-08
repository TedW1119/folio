import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { goToTab, renderApp, resetDb } from './test/helpers';

beforeEach(resetDb);

describe('App shell', () => {
  it('starts on Portfolio and switches tabs', async () => {
    const user = await renderApp();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    await goToTab(user, 'Activity');
    await goToTab(user, 'Room');
    await goToTab(user, 'Settings');
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
  });
});
