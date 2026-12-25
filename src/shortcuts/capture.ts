/**
 * Dışarıdan hızlı not girişi (BL-02, ADR-023): `akillinot://yaz?metin=...` bağlantısı uygulamayı
 * açar ve metni yazı alanına **ekler**; kaydetmez. Böylece başka bir uygulama veya kısayol
 * kullanıcıdan habersiz not oluşturamaz. iOS Kestirmeler, Android widget ve hızlı eylemler bu yolu
 * kullanır.
 */

export const CAPTURE_PATH = '/yaz';
/** Bağlantıyla gelen metin için üst sınır (çok uzun bağlantılar kesilir). */
export const MAX_CAPTURE_LENGTH = 4000;

/** İç yolda «%» yerine geçen özel karakter; kaç kez çözülürse çözülsün değişmez. */
const PERCENT_MARK = '\ue025';

/** Metni yol parametresi olarak taşımaya hazırlar; `parseCaptureText` geri çevirir. */
export function toCaptureParam(text: string): string {
  return text.replaceAll('%', PERCENT_MARK);
}

/** Route parametresinden güvenli metin: dizi ise ilki, kontrol karakterleri atılır, kırpılır. */
export function parseCaptureText(param: string | string[] | undefined): string | null {
  const raw = Array.isArray(param) ? param[0] : param;
  if (typeof raw !== 'string') {
    return null;
  }
  // Satır sonu ve sekme dışındaki kontrol karakterleri atılır.
  const cleaned = raw
    .replaceAll(PERCENT_MARK, '%')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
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

/**
 * `yaz` bağlantısını metni bozulmayacak iç yola çevirir; başka bağlantıda `null`. expo-router
 * parametreyi çözüp yeniden kodlamadan birleştiriyor: satır sonu ve «+» kayboluyor, «&» ve «#»
 * sonrası kesiliyordu. `/` ile başlayan iç yola bu işlem uygulanmaz.
 */
export function captureRedirect(url: string): string | null {
  const match = /^(?:akillinot:\/\/\/?|exps?:\/\/.*?\/--\/)yaz\/?\?(.*)$/.exec(url);
  if (match === null) {
    return null;
  }
  const params = new URLSearchParams(match[1]);
  const query = ['metin', 't'].flatMap((key) => {
    const value = params.get(key);
    // expo-router değeri birden çok kez çözer; «%50» harfe dönüşmesin diye «%» işaretle taşınır.
    return value === null ? [] : [`${key}=${encodeURIComponent(toCaptureParam(value))}`];
  });
  return `${CAPTURE_PATH}?${query.join('&')}`;
}
