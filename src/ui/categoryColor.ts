/** Bir kategorinin çip/etiket renkleri: yumuşak zemin ve okunur yazı. */
export type CategoryColor = { background: string; text: string };

/** Sakin, birbirinden ayırt edilebilir palet. Sıra değişirse renkler kayar; yalnız sona ekleyin. */
export const CATEGORY_PALETTE: readonly CategoryColor[] = [
  { background: '#dcecf7', text: '#1f4e6e' },
  { background: '#e4f1df', text: '#2f5a26' },
  { background: '#f7e6d6', text: '#7a4318' },
  { background: '#ece3f4', text: '#523a6e' },
  { background: '#f6dfe4', text: '#7a2d3d' },
  { background: '#dff1ee', text: '#1f5a53' },
  { background: '#f4efd2', text: '#66591a' },
  { background: '#e3e6f5', text: '#353f73' },
];

/** Koyu tema karşılıkları: aynı sıra, koyu zemin ve açık yazı (BL-20). */
export const CATEGORY_PALETTE_DARK: readonly CategoryColor[] = [
  { background: '#1d3444', text: '#b9dbf2' },
  { background: '#243a20', text: '#c4e5b8' },
  { background: '#45301d', text: '#f2cfae' },
  { background: '#352a45', text: '#dccbef' },
  { background: '#45242c', text: '#f2c1cc' },
  { background: '#1c3a36', text: '#b5e5dd' },
  { background: '#3d3818', text: '#ece2a6' },
  { background: '#262c4a', text: '#c6cdf2' },
];

/** Gelen Kutusu sistem kategorisi her zaman nötr gri görünür. */
export const INBOX_COLOR: CategoryColor = { background: '#e9e7e2', text: '#4a4d47' };
export const INBOX_COLOR_DARK: CategoryColor = { background: '#2e302d', text: '#c9cbc5' };

/**
 * Kategorinin saklı renk sırasını etkin temanın rengine çevirir (ADR-027). Sıra kategori
 * oluşturulurken seçilir (`pickColorIndex`), yeniden adlandırmada değişmez.
 */
export function categoryColor(
  colorIndex: number,
  isInbox = false,
  scheme: 'light' | 'dark' = 'light',
): CategoryColor {
  const dark = scheme === 'dark';
  if (isInbox) {
    return dark ? INBOX_COLOR_DARK : INBOX_COLOR;
  }
  const palette = dark ? CATEGORY_PALETTE_DARK : CATEGORY_PALETTE;
  return palette[colorIndex % palette.length];
}
