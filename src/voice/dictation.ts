/**
 * Sesle not girişi (BL-01, ADR-022) için saf yardımcılar. Konuşma metne çevrilir ve yazı alanına
 * eklenir; kullanıcı görüp düzeltir, kaydetmeye kendisi karar verir. Ses kaydı saklanmaz.
 */

export const DICTATION_LANG = 'tr-TR';

/** Sunucu üzerinden (Apple/Google) tanıma için kullanıcının bir kez verdiği onayın ayar anahtarı. */
export const VOICE_NETWORK_OK_KEY = 'voice_network_ok';

/** Söylenen metni mevcut metnin sonuna, gerekiyorsa bir boşluk veya satır sonuyla ekler. */
export function appendDictation(current: string, spoken: string): string {
  const addition = spoken.trim();
  if (addition === '') {
    return current;
  }
  if (current.trim() === '') {
    return addition;
  }
  const separator = /\s$/.test(current) ? '' : ' ';
  return `${current}${separator}${addition}`;
}

/** Cihazda yüklü dillerden Türkçe var mı (ör. "tr-TR", "tr_TR", "tr")? */
export function hasTurkishLocale(locales: readonly string[]): boolean {
  return locales.some((locale) => /^tr([-_]|$)/i.test(locale));
}

export type DictationErrorCode =
  | 'aborted'
  | 'audio-capture'
  | 'interrupted'
  | 'bad-grammar'
  | 'language-not-supported'
  | 'network'
  | 'no-speech'
  | 'not-allowed'
  | 'service-not-allowed'
  | 'busy'
  | 'client'
  | 'speech-timeout'
  | 'too-many-requests'
  | 'unknown';

/** Kullanıcıya gösterilecek kısa Türkçe hata; gösterilmeyecekse null. */
export function dictationErrorMessage(code: string): string | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'no-speech':
    case 'speech-timeout':
      return 'Ses duyulmadı. Mikrofona dokunup tekrar konuş.';
    case 'not-allowed':
      return 'Mikrofon veya konuşma tanıma izni yok. Telefon ayarlarından izin verebilirsin.';
    case 'language-not-supported':
      return 'Türkçe konuşma tanıma bu telefonda kullanılamıyor. Klavyedeki mikrofonu deneyebilirsin.';
    case 'network':
      return 'Konuşma tanıma için bağlantı gerekiyor. Klavyedeki mikrofonu deneyebilirsin.';
    case 'interrupted':
      return 'Dinleme kesildi (arama veya başka bir ses). Tekrar dene.';
    case 'busy':
    case 'too-many-requests':
      return 'Konuşma tanıma şu an meşgul. Biraz sonra tekrar dene.';
    default:
      return 'Konuşma tanınamadı. Tekrar dene ya da klavyedeki mikrofonu kullan.';
  }
}

/** Tanıma sonuç olayından en olası metni alır; boşsa null. */
export function pickTranscript(event: {
  results?: readonly { transcript?: unknown }[];
}): string | null {
  const first = event.results?.[0]?.transcript;
  return typeof first === 'string' && first.trim() !== '' ? first : null;
}
