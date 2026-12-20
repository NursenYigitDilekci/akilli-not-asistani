/**
 * AI'ya veri gönderim onayı (BL-13, PRD D-12 güncellemesi).
 *
 * Uzak işlemci (güvenli sunucu → AI sağlayıcısı) kullanılmadan önce kullanıcı, hangi verinin nereye
 * gittiğini görüp açıkça onay verir. Onay cihazda `app_settings`'te saklanır; metin değişirse sürüm
 * artırılır ve onay yeniden istenir. Onay geri alınabilir; o andan sonra girişler cihazda bekler.
 */

/** Onay metninin sürümü. Gönderilen veri veya alıcı değişirse artırılır. */
export const AI_CONSENT_VERSION = 1;

/** Ayar anahtarı: değer, onayın verildiği ISO zamanı. Anahtar sürümü içerir. */
export const AI_CONSENT_KEY = `ai_consent_v${AI_CONSENT_VERSION}`;

/** Onay ekranında gösterilen, gönderilen veri kalemleri. */
export const AI_CONSENT_ITEMS: readonly string[] = [
  'Kaydettiğin giriş metni (ayrıştırılması için).',
  'Kategori adların ve kimlikleri (doğru kategoriyi seçebilmesi için).',
  'Elle başka kategoriye taşıdığın son en fazla 10 notun metni (örnek olarak, daha iyi sınıflandırma için).',
  'Cihazının bugünkü tarihi («yarın», «cuma» gibi ifadeler için).',
];

/** Saklanan değer geçerli bir onay mı? */
export function isConsentValue(value: string | null): boolean {
  return value !== null && !Number.isNaN(Date.parse(value));
}
