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

/** Increase Contrast (prefers-contrast: more): every text token reaches 7:1, separators and fills are stronger, bars opaque. */
export const lightHC: Palette = {
  bg: '#F2F2F7', surface: '#FFFFFF', fill: '#DCDCE1', label: '#000000', secondary: '#3A3A3E', separator: '#8E8E93',
  placeholder: '#5E5E63',
  accent: '#0040A0', onAccent: '#FFFFFF', gain: '#0B5323', loss: '#9A1B10', onLoss: '#FFFFFF', warn: '#6E3700',
  tfsa: '#004F47', fhsa: '#58268F', rrsp: '#7A3300', nonreg: '#353E47',
  barBg: '#F9F9F9', overlay: 'rgba(0,0,0,0.45)',
};

export const TEXT_TOKENS = ['label', 'secondary', 'accent', 'gain', 'loss', 'warn', 'tfsa', 'fhsa', 'rrsp', 'nonreg'] as const;

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const vars = (p: Palette) => Object.entries(p).map(([k, v]) => `--${kebab(k)}:${v};`).join('');

// Light appearance only (owner's choice): the app ignores the system dark setting.
export const themeCss = (): string =>
  `:root{color-scheme:light;${vars(light)}}` +
  `@media (prefers-contrast: more){:root{${vars(lightHC)}}}`;
