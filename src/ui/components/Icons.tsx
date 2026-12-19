import type { SVGProps } from 'react';

const base: SVGProps<SVGSVGElement> = {
  viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
  strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false,
};
// Filled variants mark the selected tab, so selection never depends on color alone.
const solid: SVGProps<SVGSVGElement> = { ...base, fill: 'currentColor' };
const paper = { stroke: 'var(--surface)' };

export const IconPortfolio = () => (
  <svg {...base}><rect x="3.5" y="11" width="4" height="9" rx="1" /><rect x="10" y="5" width="4" height="15" rx="1" /><rect x="16.5" y="13" width="4" height="7" rx="1" /></svg>
);
export const IconPortfolioFilled = () => (
  <svg {...solid}><rect x="3.5" y="11" width="4" height="9" rx="1" /><rect x="10" y="5" width="4" height="15" rx="1" /><rect x="16.5" y="13" width="4" height="7" rx="1" /></svg>
);
export const IconActivity = () => (
  <svg {...base}><path d="M9 6h12M9 12h12M9 18h12" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>
);
export const IconActivityFilled = () => (
  <svg {...solid} strokeWidth={2.6}><path d="M9 6h12M9 12h12M9 18h12" /><circle cx="4.5" cy="6" r="1.2" /><circle cx="4.5" cy="12" r="1.2" /><circle cx="4.5" cy="18" r="1.2" /></svg>
);
export const IconRoom = () => <svg {...base}><path d="M4 16a8 8 0 1 1 16 0" /><path d="M12 16l4-5" /></svg>;
export const IconRoomFilled = () => (
  <svg {...solid}><path d="M4 16a8 8 0 1 1 16 0z" /><path d="M12 16l4-5" style={paper} /></svg>
);
export const IconSettings = () => (
  <svg {...base}><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></svg>
);
export const IconSettingsFilled = () => (
  <svg {...base} strokeWidth={2.4}>
    <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
    <circle cx="15" cy="6" r="2.4" fill="currentColor" /><circle cx="9" cy="12" r="2.4" fill="currentColor" /><circle cx="17" cy="18" r="2.4" fill="currentColor" />
  </svg>
);
export const IconPlus = () => <svg {...base}><path d="M12 5v14M5 12h14" /></svg>;
export const IconChevronRight = () => <svg {...base}><path d="M9 6l6 6-6 6" /></svg>;
export const IconChevronLeft = () => <svg {...base}><path d="M15 6l-6 6 6 6" /></svg>;
