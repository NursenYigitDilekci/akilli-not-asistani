import type { NoteKind } from '../domain/note';
import type { AppDatabase, SqlExecutor } from './database';
import { INBOX_CATEGORY_ID } from './schema';

/** Uygulanacak not. Tür ve tarih verilmezse not ve tarihsiz sayılır (ADR-018). */
export type NoteToApply = {
  text: string;
  categoryId: string | null;
  kind?: NoteKind;
  /** Doğrulanmış `YYYY-MM-DD`. */
  dueDate?: string | null;
  /** AI'ın önerdiği kategori adı (BL-07); yalnız not Gelen Kutusu'na giderse saklanır. */
  suggestedCategory?: string | null;
};

export type ApplyProcessingParams = {
  inputId: string;
  /** `validateProcessorOutput` ile doğrulanmış notlar; boş olmamalı. */
  notes: readonly NoteToApply[];
  /** İşlem zamanı (ISO-8601). */
  now: string;
  /** Yeni not kimliği üretir (uygulamada `randomUUID`). */
  newId: () => string;
};

export type ApplyProcessingResult =
  /** `noteIds`: yazılan notlar, girişteki sırayla. */
  | { kind: 'applied'; created: number; inInbox: number; noteIds: string[] }
  /** Giriş silinmiş ya da zaten işlenmiş: sonuç atıldı, hiçbir şey yazılmadı (D-01, AC-19, AC-23). */
  | { kind: 'discarded' };

/** Kategori hâlâ var mı? Yoksa Gelen Kutusu (D-08). `null` = belirsiz → Gelen Kutusu. */
async function resolveCategoryId(tx: SqlExecutor, categoryId: string | null): Promise<string> {
  if (categoryId === null) {
    return INBOX_CATEGORY_ID;
  }
  const row = await tx.getFirst<{ id: string }>('SELECT id FROM categories WHERE id = ?', [
    categoryId,
  ]);
  return row === null ? INBOX_CATEGORY_ID : row.id;
}

/**
 * İşlem sonucunu tek transaction'da uygular (ADR-010):
 * 1. Giriş hâlâ `pending` ise `processed` yapılır; değilse (silinmiş/zaten işlenmiş) sonuç atılır.
 *    Durum güncellemesi önce yapıldığı için aynı girişten ikinci sonuç kümesi yazılamaz.
 * 2. Her not, kategorisi uygulama anında hâlâ varsa oraya, yoksa Gelen Kutusu'na yazılır (D-08).
 * Hata olursa hiçbir değişiklik kalmaz; giriş bekleyen olarak durur.
 *
 * Aynı girişten çıkan notların sırası korunsun diye zaman damgaları milisaniye farkla verilir:
 * ilk parça en yeni olur ve «en yeni önce» listelerde en üstte görünür.
 */
export async function applyProcessingResult(
  db: AppDatabase,
  { inputId, notes, now, newId }: ApplyProcessingParams,
): Promise<ApplyProcessingResult> {
  if (notes.length === 0) {
    throw new Error('Uygulanacak not yok.');
  }
  const base = Date.parse(now);
  if (Number.isNaN(base)) {
    throw new Error('Geçersiz işlem zamanı.');
  }

  return db.transaction(async (tx) => {
    const claimed = await tx.run(
      `UPDATE note_inputs
       SET status = 'processed', processed_at = ?, next_attempt_at = NULL, last_error = NULL
       WHERE id = ? AND status = 'pending'`,
      [now, inputId],
    );
    if (claimed.changes === 0) {
      return { kind: 'discarded' } as const;
    }

    let inInbox = 0;
    const noteIds: string[] = [];
    for (const [index, note] of notes.entries()) {
      const categoryId = await resolveCategoryId(tx, note.categoryId);
      if (categoryId === INBOX_CATEGORY_ID) {
        inInbox += 1;
      }
      const at = new Date(base - index).toISOString();
      // Kategori bu arada silindiyse (D-08) öneri de anlamlı değildir; yalnız AI'ın kendisi
      // Gelen Kutusu dediği notta tutulur.
      const suggested =
        note.categoryId === null ? (note.suggestedCategory?.trim() || null) : null;
      const noteId = newId();
      noteIds.push(noteId);
      await tx.run(
        `INSERT INTO notes
           (id, text, category_id, created_at, updated_at, kind, due_date, suggested_category)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          noteId,
          note.text,
          categoryId,
          at,
          at,
          note.kind ?? 'note',
          note.dueDate ?? null,
          suggested,
        ],
      );
    }
    return { kind: 'applied', created: notes.length, inInbox, noteIds } as const;
  });
}
