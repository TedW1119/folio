export interface Palette {
  bg: string; surface: string; fill: string; label: string; secondary: string; separator: string;
  accent: string; onAccent: string; gain: string; loss: string; warn: string;
  tfsa: string; fhsa: string; rrsp: string; nonreg: string; barBg: string; overlay: string;
}

// Contrast (on surface / on bg) was verified with the test in tokens.test.ts.
export const light: Palette = {
  bg: '#F2F2F7', surface: '#FFFFFF', fill: '#E9E9EE', label: '#000000', secondary: '#6C6C70', separator: '#C6C6C8',
  accent: '#0066CC', onAccent: '#FFFFFF', gain: '#1B7A36', loss: '#C42B1C', warn: '#A35200',
  tfsa: '#00776B', fhsa: '#7A3FB8', rrsp: '#B04A00', nonreg: '#4F5B66',
  barBg: 'rgba(249,249,249,0.82)', overlay: 'rgba(0,0,0,0.35)',
};

export const dark: Palette = {
  bg: '#000000', surface: '#1C1C1E', fill: '#2C2C2E', label: '#FFFFFF', secondary: '#AEAEB2', separator: '#38383A',
  accent: '#4DA3FF', onAccent: '#000000', gain: '#3DD16A', loss: '#FF6B60', warn: '#FFB340',
  tfsa: '#45D6C4', fhsa: '#C49BFF', rrsp: '#FF9F5A', nonreg: '#A7B4C0',
  barBg: 'rgba(22,22,24,0.82)', overlay: 'rgba(0,0,0,0.55)',
};

export const TEXT_TOKENS = ['label', 'secondary', 'accent', 'gain', 'loss', 'warn', 'tfsa', 'fhsa', 'rrsp', 'nonreg'] as const;

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const vars = (p: Palette) => Object.entries(p).map(([k, v]) => `--${kebab(k)}:${v};`).join('');

export const themeCss = (): string =>
  `:root{color-scheme:light dark;${vars(light)}}@media (prefers-color-scheme: dark){:root{${vars(dark)}}}`;
