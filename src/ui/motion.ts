/** iOS-like curve used for the sheet, swipe snap-back and segmented indicator. */
export const IOS_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * True when animations should be skipped: the user asked for reduced motion, or the environment can't
 * report it (no matchMedia, e.g. jsdom), in which case nothing would animate anyway.
 */
export function motionReduced(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Runs `done` once, after `el` fires transitionend/animationend for itself or after `fallbackMs`,
 * whichever is first, so an interrupted or missing event never leaves UI stuck. Returns a cancel function.
 */
export function afterMotion(el: HTMLElement | null, fallbackMs: number, done: () => void): () => void {
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    cleanup();
    done();
  };
  const onEnd = (e: Event) => {
    if (e.target === el) finish();
  };
  const timer = window.setTimeout(finish, fallbackMs);
  el?.addEventListener('transitionend', onEnd);
  el?.addEventListener('animationend', onEnd);
  function cleanup() {
    window.clearTimeout(timer);
    el?.removeEventListener('transitionend', onEnd);
    el?.removeEventListener('animationend', onEnd);
  }
  return () => {
    finished = true;
    cleanup();
  };
}
