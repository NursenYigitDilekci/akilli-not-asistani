/**
 * Eski notu yeniden gösterme (BL-18, ADR-018): ana ekranda her gün bir eski not öne çıkar ki
 * notlar unutulmasın (ADHD dostu). Seçim gün içinde sabittir; ertesi gün değişir.
 */

/** Yeniden gösterilecek notun en az yaşı (gün). */
export const RESURFACE_MIN_AGE_DAYS = 7;

/** Ayar anahtarları (`app_settings`). */
export const RESURFACE_ENABLED_KEY = 'resurface_enabled';
export const RESURFACE_HIDDEN_ON_KEY = 'resurface_hidden_on';

/** FNV-1a 32 bit; aynı gün aynı sonucu verir. */
function hash(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Bugünün adayları arasından hangisi? Aday yoksa `null`. */
export function resurfaceIndex(dateKey: string, candidateCount: number): number | null {
  if (candidateCount <= 0) {
    return null;
  }
  return hash(`resurface:${dateKey}`) % candidateCount;
}

/** «12 gün önce», «3 ay önce», «1 yıl önce». */
export function ageLabel(days: number): string {
  if (days < 30) {
    return `${days} gün önce`;
  }
  if (days < 365) {
    return `${Math.floor(days / 30)} ay önce`;
  }
  return `${Math.floor(days / 365)} yıl önce`;
}
