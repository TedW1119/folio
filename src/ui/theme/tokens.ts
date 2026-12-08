export interface Palette {
  bg: string; surface: string; fill: string; label: string; secondary: string; separator: string;
  /** Placeholder text. Intentionally lighter than secondary and exempt from 4.5:1 (it isn't content). */
  placeholder: string;
  accent: string; onAccent: string; gain: string; loss: string; onLoss: string; warn: string;
  tfsa: string; fhsa: string; rrsp: string; nonreg: string; barBg: string; overlay: string;
}

// Contrast (on surface / on bg) was verified with the test in tokens.test.ts.
export const light: Palette = {
  bg: '#F2F2F7', surface: '#FFFFFF', fill: '#E9E9EE', label: '#000000', secondary: '#6C6C70', separator: '#C6C6C8',
  placeholder: '#8E8E93',
  accent: '#0066CC', onAccent: '#FFFFFF', gain: '#1B7A36', loss: '#C42B1C', onLoss: '#FFFFFF', warn: '#A35200',
  tfsa: '#00776B', fhsa: '#7A3FB8', rrsp: '#B04A00', nonreg: '#4F5B66',
  barBg: 'rgba(249,249,249,0.92)', overlay: 'rgba(0,0,0,0.35)',
};

export const dark: Palette = {
  bg: '#000000', surface: '#1C1C1E', fill: '#2C2C2E', label: '#FFFFFF', secondary: '#AEAEB2', separator: '#38383A',
  placeholder: '#7C7C80',
  accent: '#4DA3FF', onAccent: '#000000', gain: '#3DD16A', loss: '#FF6B60', onLoss: '#000000', warn: '#FFB340',
  tfsa: '#45D6C4', fhsa: '#C49BFF', rrsp: '#FF9F5A', nonreg: '#A7B4C0',
  barBg: 'rgba(22,22,24,0.94)', overlay: 'rgba(0,0,0,0.55)',
};

/** Increase Contrast (prefers-contrast: more): every text token reaches 7:1, separators and fills are stronger, bars opaque. */
export const lightHC: Palette = {
  bg: '#F2F2F7', surface: '#FFFFFF', fill: '#DCDCE1', label: '#000000', secondary: '#3A3A3E', separator: '#8E8E93',
  placeholder: '#5E5E63',
  accent: '#0040A0', onAccent: '#FFFFFF', gain: '#0B5323', loss: '#9A1B10', onLoss: '#FFFFFF', warn: '#6E3700',
  tfsa: '#004F47', fhsa: '#58268F', rrsp: '#7A3300', nonreg: '#353E47',
  barBg: '#F9F9F9', overlay: 'rgba(0,0,0,0.45)',
};

export const darkHC: Palette = {
  bg: '#000000', surface: '#1C1C1E', fill: '#3A3A3C', label: '#FFFFFF', secondary: '#D1D1D6', separator: '#636366',
  placeholder: '#AEAEB2',
  accent: '#8CC4FF', onAccent: '#000000', gain: '#6FE08F', loss: '#FF9A92', onLoss: '#000000', warn: '#FFCC80',
  tfsa: '#7DE6D8', fhsa: '#D9BFFF', rrsp: '#FFBF8F', nonreg: '#CBD4DC',
  barBg: '#161618', overlay: 'rgba(0,0,0,0.65)',
};

export const TEXT_TOKENS = ['label', 'secondary', 'accent', 'gain', 'loss', 'warn', 'tfsa', 'fhsa', 'rrsp', 'nonreg'] as const;

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const vars = (p: Palette) => Object.entries(p).map(([k, v]) => `--${kebab(k)}:${v};`).join('');

// Order matters: dark overrides light, and dark+more-contrast comes last.
export const themeCss = (): string =>
  `:root{color-scheme:light dark;${vars(light)}}` +
  `@media (prefers-contrast: more){:root{${vars(lightHC)}}}` +
  `@media (prefers-color-scheme: dark){:root{${vars(dark)}}}` +
  `@media (prefers-color-scheme: dark) and (prefers-contrast: more){:root{${vars(darkHC)}}}`;
