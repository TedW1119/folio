export interface Palette {
  bg: string; surface: string;
  /** Light grey for grouped content (lists, room sections, form rows). Text tokens must pass on it too. */
  tile: string;
  fill: string; label: string; secondary: string; separator: string;
  /** Placeholder text. Intentionally lighter than secondary and exempt from 4.5:1 (it isn't content). */
  placeholder: string;
  accent: string; onAccent: string; gain: string; loss: string; onLoss: string; warn: string;
  barBg: string; overlay: string;
}

// White page, light grey tiles, ink, graphite, and gain/loss/warn.
// Contrast (on bg, surface and tile) is verified by tokens.test.ts.
export const light: Palette = {
  bg: '#FFFFFF', surface: '#FFFFFF', tile: '#F4F4F5', fill: '#E4E4E7', label: '#000000', secondary: '#5E6166', separator: '#E4E4E7',
  placeholder: '#A1A1AA',
  accent: '#000000', onAccent: '#FFFFFF', gain: '#0B7A3E', loss: '#C5281C', onLoss: '#FFFFFF', warn: '#8F5A00',
  barBg: '#FFFFFF', overlay: 'rgba(0,0,0,0.3)',
};

/** Increase Contrast (prefers-contrast: more): every text token reaches 7:1 and rules are darker. */
export const lightHC: Palette = {
  bg: '#FFFFFF', surface: '#FFFFFF', tile: '#F4F4F5', fill: '#C9C9CF', label: '#000000', secondary: '#3F4246', separator: '#8E9096',
  placeholder: '#6B6E73',
  accent: '#000000', onAccent: '#FFFFFF', gain: '#075C2E', loss: '#9A1B10', onLoss: '#FFFFFF', warn: '#6B3F00',
  barBg: '#FFFFFF', overlay: 'rgba(0,0,0,0.4)',
};

export const TEXT_TOKENS = ['label', 'secondary', 'accent', 'gain', 'loss', 'warn'] as const;

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const vars = (p: Palette) => Object.entries(p).map(([k, v]) => `--${kebab(k)}:${v};`).join('');

// Light appearance only (owner's choice): the app ignores the system dark setting.
export const themeCss = (): string =>
  `:root{color-scheme:light;${vars(light)}}` +
  `@media (prefers-contrast: more){:root{${vars(lightHC)}}}`;
