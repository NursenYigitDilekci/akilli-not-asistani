import {
  CATEGORY_PALETTE,
  CATEGORY_PALETTE_DARK,
  INBOX_COLOR,
  INBOX_COLOR_DARK,
  categoryColor,
} from '../categoryColor';
import { darkColors, lightColors } from '../theme';

describe('categoryColor', () => {
  it('aynı kimlik için her zaman aynı rengi verir', () => {
    const id = 'b7c1a2f0-0000-4000-8000-000000000001';
    expect(categoryColor(id)).toBe(categoryColor(id));
  });

  it('her zaman paletteki bir rengi döndürür', () => {
    for (let i = 0; i < 50; i++) {
      expect(CATEGORY_PALETTE).toContain(categoryColor(`kategori-${i}`));
    }
  });

  it('farklı kimlikler paletin birden fazla rengine dağılır', () => {
    const used = new Set(
      Array.from({ length: 40 }, (_, i) => categoryColor(`kategori-${i}`)),
    );
    expect(used.size).toBeGreaterThan(3);
  });

  it('Gelen Kutusu nötr renktedir', () => {
    expect(categoryColor('herhangi', true)).toBe(INBOX_COLOR);
  });

  it('koyu temada aynı kimlik aynı sıradaki koyu rengi alır (BL-20)', () => {
    expect(CATEGORY_PALETTE_DARK).toHaveLength(CATEGORY_PALETTE.length);
    for (let i = 0; i < 20; i++) {
      const id = `kategori-${i}`;
      const lightIndex = CATEGORY_PALETTE.indexOf(categoryColor(id));
      expect(CATEGORY_PALETTE_DARK.indexOf(categoryColor(id, false, 'dark'))).toBe(lightIndex);
    }
    expect(categoryColor('herhangi', true, 'dark')).toBe(INBOX_COLOR_DARK);
  });
});

describe('tema paletleri', () => {
  it('açık ve koyu palet aynı anahtarları taşır', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort());
  });
});
