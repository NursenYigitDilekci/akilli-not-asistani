/**
 * Not girişi için saf (UI'dan bağımsız) kurallar.
 * PRD AC-14: boş veya yalnız boşluk içeren metin kaydedilmez.
 */
export function isBlankNoteText(text: string): boolean {
  return text.trim().length === 0;
}
