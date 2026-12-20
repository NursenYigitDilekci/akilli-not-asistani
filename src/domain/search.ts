import { toTurkishLowerCase } from './categoryName';

/** Arama sonucunda gösterilen en fazla not (BL-19). */
export const SEARCH_RESULT_LIMIT = 50;

/** Arama sorgusunu kelimelere ayırır; Türkçe kurallarla küçük harfe çevrilir. */
export function searchTerms(query: string): string[] {
  return toTurkishLowerCase(query)
    .split(/\s+/)
    .filter((term) => term.length > 0);
}

/**
 * Metin, sorgunun tüm kelimelerini (sırası fark etmeksizin, kelime parçası olarak) içeriyor mu?
 * «İ/ı» dahil büyük/küçük harf fark etmez: «istanbul» → «İstanbul'a git» eşleşir.
 */
export function matchesSearch(text: string, terms: readonly string[]): boolean {
  if (terms.length === 0) {
    return false;
  }
  const haystack = toTurkishLowerCase(text);
  return terms.every((term) => haystack.includes(term));
}
