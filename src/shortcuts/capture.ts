/**
 * Dışarıdan hızlı not girişi (BL-02, ADR-023): `akillinot://yaz?metin=...` bağlantısı uygulamayı
 * açar ve metni yazı alanına **ekler**; kaydetmez. Böylece başka bir uygulama veya kısayol
 * kullanıcıdan habersiz not oluşturamaz. iOS Kestirmeler, Android widget ve hızlı eylemler bu yolu
 * kullanır.
 */

export const CAPTURE_PATH = '/yaz';
/** Bağlantıyla gelen metin için üst sınır (çok uzun bağlantılar kesilir). */
export const MAX_CAPTURE_LENGTH = 4000;

/** Route parametresinden güvenli metin: dizi ise ilki, kontrol karakterleri atılır, kırpılır. */
export function parseCaptureText(param: string | string[] | undefined): string | null {
  const raw = Array.isArray(param) ? param[0] : param;
  if (typeof raw !== 'string') {
    return null;
  }
  // Satır sonu ve sekme dışındaki kontrol karakterleri atılır.
  const cleaned = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (cleaned === '') {
    return null;
  }
  return cleaned.slice(0, MAX_CAPTURE_LENGTH);
}

/** Kısayol ve widget'ların açacağı bağlantı. */
export function captureUrl(scheme: string, text?: string): string {
  const base = `${scheme}://yaz`;
  return text === undefined || text === '' ? base : `${base}?metin=${encodeURIComponent(text)}`;
}
