import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { themeCss } from './ui/theme/tokens';
import './ui/global.css';
import { requestPersistence } from './db/repo';
import { reportError } from './ui/components/ErrorBanner';

const style = document.createElement('style');
style.textContent = themeCss();
document.head.appendChild(style);

// Any write that escapes a handler still surfaces in the persistent banner instead of failing silently.
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));

void requestPersistence();

// New versions load on the next launch or resume, without closing the app twice.
if (import.meta.env.PROD) void import('./ui/update/appUpdate').then((m) => m.startAppUpdates());

async function start() {
  // DEV ONLY: ?demo resets the database to sample data for screenshots. Compiled out of production builds.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
    try {
      const { seedDemo } = await import('./dev/seed');
      await seedDemo();
    } catch (e) {
      console.error('demo seed failed', e);
    }
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
void start();
