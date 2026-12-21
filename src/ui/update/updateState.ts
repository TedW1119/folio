/**
 * App-update state, kept free of the service-worker module so the UI (and tests) can use it anywhere.
 * appUpdate.ts registers the service worker in production and feeds this module.
 */
type Listener = (ready: boolean) => void;

let applier: (() => void) | null = null;
let ready = false;
const listeners = new Set<Listener>();

/** True while a sheet (form) is open, so an automatic reload could throw away what's being typed. */
export const isEditing = (): boolean => document.querySelector('[role="dialog"]') !== null;

export function setUpdateApplier(fn: () => void): void {
  applier = fn;
}

/** Called when a new version has downloaded. Reloads now unless the user is mid-edit; then waits for a tap. */
export function needsUpdate(editing: boolean = isEditing()): void {
  if (!editing) {
    applyUpdate();
    return;
  }
  ready = true;
  listeners.forEach((l) => l(true));
}

export function applyUpdate(): void {
  applier?.();
}

export function subscribeUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener(ready);
  return () => listeners.delete(listener);
}

/** Test helper. */
export function __resetUpdateState(): void {
  applier = null;
  ready = false;
  listeners.clear();
}
