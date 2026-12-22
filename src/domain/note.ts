/** Not türü (BL-03): bilgi notu ya da yapılacak iş. */
export type NoteKind = 'note' | 'task';

/** Kullanıcının görüntüleyip düzenleyebildiği, bir kategoriye bağlı bağımsız not. */
export type Note = {
  id: string;
  text: string;
  categoryId: string;
  categoryName: string;
  /** Kategorisinin paletteki renk sırası (ADR-027). */
  categoryColorIndex: number;
  createdAt: string;
  updatedAt: string;
  kind: NoteKind;
  /** Cihazın yerel tarihi, `YYYY-MM-DD` (BL-05); yoksa `null`. */
  dueDate: string | null;
  /** Görev tamamlandıysa zamanı (BL-04); notlarda her zaman `null`. */
  completedAt: string | null;
  /** Gelen Kutusu'ndaki not için AI'ın önerdiği kategori adı (BL-07); yoksa `null`. */
  suggestedCategory: string | null;
};

export type NoteError = 'empty' | 'not_found' | 'category_not_found' | 'invalid_date' | 'not_task';

export type NoteResult = { ok: true } | { ok: false; error: NoteError };

/** Ana ekranda gösterilen son not sayısı (PRD D-11). */
export const RECENT_NOTES_LIMIT = 10;

export function noteErrorMessage(error: NoteError): string {
  switch (error) {
    case 'empty':
      return 'Not metni boş olamaz.';
    case 'not_found':
      return 'Not bulunamadı; silinmiş olabilir.';
    case 'category_not_found':
      return 'Hedef kategori bulunamadı; silinmiş olabilir.';
    case 'invalid_date':
      return 'Geçersiz tarih. GG.AA.YYYY biçiminde yazın (ör. 25.12.2026).';
    case 'not_task':
      return 'Yalnız görevler tamamlanabilir.';
  }
}
