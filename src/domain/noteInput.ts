/**
 * Not girişi (NoteInput): kullanıcının Kaydet ile cihaza yazdığı ham metin.
 * P1'de yalnız «pending» (bekleyen) durumu vardır; işleme P2'de eklenir.
 * Bekleyen giriş düzenlenemez, yalnız silinebilir (PRD D-01).
 */
export type NoteInputStatus = 'pending';

export type NoteInput = {
  id: string;
  rawText: string;
  status: NoteInputStatus;
  createdAt: string;
};

/** PRD AC-14: boş veya yalnız boşluk içeren metin kaydedilmez. */
export function isBlankNoteText(text: string): boolean {
  return text.trim().length === 0;
}
