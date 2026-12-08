import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// jsdom doesn't implement scrolling.
window.scrollTo = (() => {}) as typeof window.scrollTo;

// jsdom has no PointerEvent, so fireEvent.pointer* would drop clientX. A MouseEvent subclass is enough here.
if (typeof window.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  }
  window.PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent;
}
