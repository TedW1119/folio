import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { TEXT_TOKENS, light, lightHC, themeCss } from './tokens';

describe('contrast', () => {
  it('computes WCAG ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1);
  });
});

describe('tokens', () => {
  const palettes = [['light', light, 4.5], ['lightHC', lightHC, 7]] as const;
  for (const [name, palette, min] of palettes) {
    for (const token of TEXT_TOKENS) {
      it(`${name} ${token} meets ${min}:1 on surface, background and tile`, () => {
        expect(contrastRatio(palette[token], palette.surface)).toBeGreaterThanOrEqual(min);
        expect(contrastRatio(palette[token], palette.bg)).toBeGreaterThanOrEqual(min);
        expect(contrastRatio(palette[token], palette.tile)).toBeGreaterThanOrEqual(min);
      });
    }
    it(`${name} onAccent meets ${min}:1 on accent`, () => {
      expect(contrastRatio(palette.onAccent, palette.accent)).toBeGreaterThanOrEqual(min);
    });
    it(`${name} onLoss meets ${min}:1 on loss (swipe Delete)`, () => {
      expect(contrastRatio(palette.onLoss, palette.loss)).toBeGreaterThanOrEqual(min);
    });
    it(`${name} placeholder is lighter than secondary text`, () => {
      expect(contrastRatio(palette.placeholder, palette.surface)).toBeLessThan(contrastRatio(palette.secondary, palette.surface));
    });
  }

  it('is a white page with grey tiles, black accent, no account-type tints', () => {
    for (const palette of [light, lightHC]) {
      expect(palette.bg).toBe('#FFFFFF');
      expect(palette.surface).toBe('#FFFFFF');
      expect(palette.tile).not.toBe(palette.bg);
      expect(palette.accent).toBe(palette.label);
      expect(Object.keys(palette)).not.toContain('tfsa');
    }
  });

  it('emits light-only CSS variables plus increased contrast', () => {
    const css = themeCss();
    expect(css).toContain('color-scheme:light;');
    expect(css).toContain('--on-accent:#FFFFFF;');
    expect(css).toContain('@media (prefers-contrast: more)');
    expect(css).not.toContain('prefers-color-scheme');
    expect(css).toContain('--on-loss:');
    expect(css).toContain('--placeholder:');
  });
});
