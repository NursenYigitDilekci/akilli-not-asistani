/**
 * Kategori adı kuralları (PRD D-06, AC-12).
 * - Baş/son boşluklar kırpılır.
 * - Büyük/küçük harf fark etmez («Market» = «market»).
 * - Türkçe harfler doğru karşılaştırılır: «İ»→«i», «I»→«ı».
 *
 * Karşılaştırma anahtarı veritabanında UNIQUE tutulur; mükerrer adı veritabanı da engeller.
 */

export type CategoryNameResult =
  | { ok: true; name: string; key: string }
  | { ok: false; error: 'empty' };

/** Türkçe kurallarla küçük harfe çevirir. Cihazın Intl/locale desteğine bağlı kalmamak için elle yapılır. */
export function toTurkishLowerCase(value: string): string {
  return value
    .normalize('NFC')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase();
}

/** Mükerrer kontrolünde kullanılan karşılaştırma anahtarı. */
export function categoryNameKey(name: string): string {
  return toTurkishLowerCase(name.trim());
}

/** Kullanıcının girdiği adı doğrular; geçerliyse kaydedilecek adı ve anahtarı döndürür. */
export function validateCategoryName(input: string): CategoryNameResult {
  const name = input.trim();
  if (name.length === 0) {
    return { ok: false, error: 'empty' };
  }
  return { ok: true, name, key: categoryNameKey(name) };
}
