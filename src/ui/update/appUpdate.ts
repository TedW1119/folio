import { registerSW } from 'virtual:pwa-register';
import { needsUpdate, setUpdateApplier } from './updateState';

const CHECK_EVERY_MS = 30 * 60 * 1000;

/** Production only (imported dynamically from main.tsx). Checks for new versions on launch and on resume. */
export function startAppUpdates(): void {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => needsUpdate(),
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (document.visibilityState === 'visible') void registration.update();
      };
      document.addEventListener('visibilitychange', check);
      setInterval(check, CHECK_EVERY_MS);
    },
  });
  // Activates the waiting version and reloads the page into it.
  setUpdateApplier(() => void updateSW(true));
}
