/**
 * Not girişi (NoteInput): kullanıcının Kaydet ile cihaza yazdığı ham metin.
 * - `pending`: kayıtlı, henüz işlenmedi (ekranda «Bekliyor» / «İşleniyor»).
 * - `processed`: notlara ayrıldı; ham metin kullanıcıya gösterilmez (D-07).
 * Bekleyen giriş düzenlenemez, yalnız silinebilir (PRD D-01).
 * «İşlenemedi» durumu ve otomatik tekrar deneme P3'te eklenir.
 */
export type NoteInputStatus = 'pending' | 'processed';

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
