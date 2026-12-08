import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { db } from '../db/db';

export async function resetDb() {
  await db.delete();
  await db.open();
}

export async function renderApp() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('heading', { name: 'Portfolio', level: 1 });
  return user;
}

export async function goToTab(user: ReturnType<typeof userEvent.setup>, name: 'Portfolio' | 'Activity' | 'Room' | 'Settings') {
  await user.click(screen.getByRole('button', { name }));
  await screen.findByRole('heading', { name, level: 1 });
}
