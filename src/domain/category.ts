/** Kategori. Gelen Kutusu sistem kategorisidir; yeniden adlandırılamaz ve silinemez (AC-13). */
export type Category = {
  id: string;
  name: string;
  isInbox: boolean;
  noteCount: number;
  /** Paletteki renk sırası (ADR-027); Gelen Kutusu'nda kullanılmaz. */
  colorIndex: number;
};

export type CategoryError = 'empty' | 'duplicate' | 'inbox' | 'not_found';

export type CategoryResult<T> = { ok: true; value: T } | { ok: false; error: CategoryError };

/** Kullanıcıya gösterilecek anlaşılır hata metni (AC-12, AC-13). */
export function categoryErrorMessage(error: CategoryError): string {
  switch (error) {
    case 'empty':
      return 'Kategori adı boş olamaz.';
    case 'duplicate':
      return 'Bu adla bir kategori zaten var.';
    case 'inbox':
      return 'Kategorisiz bölümü değiştirilemez veya silinemez.';
    case 'not_found':
      return 'Kategori bulunamadı; liste yenilendi.';
  }
}
