import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { TEXT_TOKENS, dark, light, themeCss } from './tokens';

describe('contrast', () => {
  it('computes WCAG ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1);
  });
});

describe('tokens', () => {
  for (const [name, palette] of [['light', light], ['dark', dark]] as const) {
    for (const token of TEXT_TOKENS) {
      it(`${name} ${token} meets 4.5:1 on surface and background`, () => {
        expect(contrastRatio(palette[token], palette.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette[token], palette.bg)).toBeGreaterThanOrEqual(4.5);
      });
    }
    it(`${name} onAccent meets 4.5:1 on accent`, () => {
      expect(contrastRatio(palette.onAccent, palette.accent)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('emits CSS variables for both appearances', () => {
    const css = themeCss();
    expect(css).toContain('--on-accent:#FFFFFF;');
    expect(css).toContain('@media (prefers-color-scheme: dark)');
  });
});
