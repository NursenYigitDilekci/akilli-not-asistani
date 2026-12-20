import { CATEGORY_PALETTE, INBOX_COLOR, categoryColor } from '../categoryColor';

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
});
