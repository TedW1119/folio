import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/instrument-serif/latin-400.css';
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
