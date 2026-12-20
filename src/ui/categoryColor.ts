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

/** Gelen Kutusu sistem kategorisi her zaman nötr gri görünür. */
export const INBOX_COLOR: CategoryColor = { background: '#e9e7e2', text: '#4a4d47' };

/** FNV-1a 32 bit: kısa, deterministik, bağımlılıksız. */
function hash(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Kategori kimliğinden sabit renk üretir; şema değişmez (ADR-017).
 * Kimlik değişmediği sürece yeniden adlandırmada renk aynı kalır.
 */
export function categoryColor(categoryId: string, isInbox = false): CategoryColor {
  if (isInbox) {
    return INBOX_COLOR;
  }
  return CATEGORY_PALETTE[hash(categoryId) % CATEGORY_PALETTE.length];
}
