/** Kullanıcının görüntüleyip düzenleyebildiği, bir kategoriye bağlı bağımsız not. */
export type Note = {
  id: string;
  text: string;
  categoryId: string;
  categoryName: string;
  createdAt: string;
  updatedAt: string;
};

export type NoteError = 'empty' | 'not_found' | 'category_not_found';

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
  }
}
