import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// jsdom doesn't implement scrolling.
window.scrollTo = (() => {}) as typeof window.scrollTo;
