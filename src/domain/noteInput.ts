/**
 * Not girişi (NoteInput): kullanıcının Kaydet ile cihaza yazdığı ham metin.
 * - `pending`: kayıtlı, henüz işlenmedi (ekranda «Bekliyor» / «İşleniyor» / «Tekrar denenecek»).
 * - `failed`: otomatik denemeler tükendi veya yanıt bozuk; «İşlenemedi» kartı (D-02, D-04).
 * - `processed`: notlara ayrıldı; ham metin kullanıcıya gösterilmez, 30 gün sonra silinir (D-07).
 * Bekleyen/işlenemedi girişi düzenlenemez, yalnız silinebilir (PRD D-01).
 */
export type NoteInputStatus = 'pending' | 'processed' | 'failed';

/** Son başarısız denemenin nedeni. Kullanıcı verisi içermez. */
export type FailureReason = 'error' | 'timeout' | 'malformed';

export type NoteInput = {
  id: string;
  rawText: string;
  status: NoteInputStatus;
  createdAt: string;
  /** Başarısız otomatik deneme sayısı. */
  attemptCount: number;
  lastError: FailureReason | null;
};

/** D-02: otomatik deneme sayısı (öneri: 3). */
export const MAX_AUTO_ATTEMPTS = 3;

/** D-07: işlenmiş ham metnin saklama süresi. */
export const PROCESSED_RAW_TEXT_RETENTION_DAYS = 30;

/** Artan bekleme: 1. hatadan sonra `base`, 2.'den sonra 2×`base`… */
export function retryDelayMs(failedAttempts: number, baseMs: number): number {
  return baseMs * 2 ** Math.max(0, failedAttempts - 1);
}

/** PRD AC-14: boş veya yalnız boşluk içeren metin kaydedilmez. */
export function isBlankNoteText(text: string): boolean {
  return text.trim().length === 0;
}

export function failureReasonMessage(reason: FailureReason | null): string {
  switch (reason) {
    case 'timeout':
      return 'İşlem zaman aşımına uğradı.';
    case 'malformed':
      return 'İşlemcinin yanıtı anlaşılamadı.';
    case 'error':
    case null:
      return 'İşlem servisi hata verdi.';
  }
}
