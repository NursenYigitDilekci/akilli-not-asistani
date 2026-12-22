import { CATEGORY_COLOR_COUNT } from '../../domain/categoryColorIndex';
import {
  CATEGORY_PALETTE,
  CATEGORY_PALETTE_DARK,
  INBOX_COLOR,
  INBOX_COLOR_DARK,
  categoryColor,
} from '../categoryColor';
import { darkColors, lightColors } from '../theme';

describe('categoryColor', () => {
  it('palet boyu, renk seçiminin bildiği sayıyla aynıdır', () => {
    expect(CATEGORY_PALETTE).toHaveLength(CATEGORY_COLOR_COUNT);
    expect(CATEGORY_PALETTE_DARK).toHaveLength(CATEGORY_COLOR_COUNT);
  });

  it('sıradaki rengi verir; palet dışındaki sıra başa döner', () => {
    expect(categoryColor(2)).toBe(CATEGORY_PALETTE[2]);
    expect(categoryColor(CATEGORY_COLOR_COUNT + 1)).toBe(CATEGORY_PALETTE[1]);
  });

  it('koyu temada aynı sıradaki koyu rengi alır (BL-20)', () => {
    expect(categoryColor(3, false, 'dark')).toBe(CATEGORY_PALETTE_DARK[3]);
  });

  it('Gelen Kutusu her temada nötr renktedir', () => {
    expect(categoryColor(4, true)).toBe(INBOX_COLOR);
    expect(categoryColor(4, true, 'dark')).toBe(INBOX_COLOR_DARK);
  });
});

/** WCAG 2 kontrast oranı. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5]
      .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

describe.each([
  ['açık', lightColors],
  ['koyu', darkColors],
])('%s tema kontrastı (ADR-027)', (_name, c) => {
  it.each([
    ['yer tutucu', c.placeholder, c.surface],
    ['yer tutucu (zeminde)', c.placeholder, c.background],
    ['soluk metin', c.textMuted, c.background],
    ['seçili olmayan segment', c.textMuted, c.surfaceMuted],
    ['seçili segment', c.text, c.segmentSelected],
    ['pasif düğme', c.onAccentDisabled, c.accentDisabled],
    ['düğme', c.onAccent, c.accent],
  ])('%s en az 4,5:1', (_label, text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('tema paletleri', () => {
  it('açık ve koyu palet aynı anahtarları taşır', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort());
  });
});
