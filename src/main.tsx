import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { themeCss } from './ui/theme/tokens';
import './ui/global.css';
import { requestPersistence } from './db/repo';

const style = document.createElement('style');
style.textContent = themeCss();
document.head.appendChild(style);

void requestPersistence();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
