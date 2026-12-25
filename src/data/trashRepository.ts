import { trashCutoff } from '../domain/trash';
import type { AppDatabase, SqlExecutor } from './database';
import { INBOX_CATEGORY_ID } from './schema';

/**
 * Çöp kutusu (BL-29, ADR-033). Silinen not `notes`'tan çıkar, içeriği yalnız bu telefonda
 * `trashed_notes`'ta 30 gün durur. Böylece eşitlemede silme hemen yayılır ve listeler, arama,
 * hatırlatmalar silinen notu hiç görmez.
 */
export type TrashedNote = {
  id: string;
  text: string;
  categoryName: string;
  trashedAt: string;
};

const NOTE_COLUMNS = `text, category_id, created_at, updated_at, kind, due_date, completed_at,
  suggested_category, category_corrected_at, remind_at, pinned_at`;

/** Notu çöp kutusuna taşır; not yoksa (veya verilen kategoride değilse) `false`. */
export async function moveToTrash(
  tx: SqlExecutor,
  id: string,
  trashedAt: string,
  categoryId?: string,
): Promise<boolean> {
  const row = await tx.getFirst<{ category_id: string }>(
    'SELECT category_id FROM notes WHERE id = ?',
    [id],
  );
  if (row === null || (categoryId !== undefined && row.category_id !== categoryId)) {
    return false;
  }
  await tx.run(
    `INSERT OR REPLACE INTO trashed_notes (id, trashed_at, ${NOTE_COLUMNS})
     SELECT id, ?, ${NOTE_COLUMNS} FROM notes WHERE id = ?`,
    [trashedAt, id],
  );
  await tx.run('DELETE FROM notes WHERE id = ?', [id]);
  return true;
}

/** Çöp kutusundaki notlar, son silinen önce. Süresi dolan görünmez. */
export async function listTrash(db: SqlExecutor, now: Date = new Date()): Promise<TrashedNote[]> {
  const rows = await db.getAll<{
    id: string;
    text: string;
    category_name: string;
    trashed_at: string;
  }>(
    `SELECT t.id, t.text, t.trashed_at,
            COALESCE(c.name, (SELECT name FROM categories WHERE id = ?)) AS category_name
     FROM trashed_notes t LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.trashed_at > ?
     ORDER BY t.trashed_at DESC, t.id DESC`,
    [INBOX_CATEGORY_ID, trashCutoff(now)],
  );
  return rows.map((row) => ({
    id: row.id,
    text: row.text,
    categoryName: row.category_name,
    trashedAt: row.trashed_at,
  }));
}

export async function countTrash(db: SqlExecutor): Promise<number> {
  const row = await db.getFirst<{ n: number }>(
    'SELECT COUNT(*) AS n FROM trashed_notes WHERE trashed_at > ?',
    [trashCutoff(new Date())],
  );
  return row?.n ?? 0;
}

/**
 * Notları çöp kutusundan geri getirir; geri gelen not sayısını döner. Not yeni kimlikle yazılır:
 * eşitlemede silme her zaman kazandığı için (ADR-021) eski kimlik bir daha kullanılmaz. Kategori
 * bu arada silindiyse not Gelen Kutusu'na döner. Tek transaction; tekrar çağrı etkisizdir.
 */
export async function restoreNotes(
  db: AppDatabase,
  ids: readonly string[],
  newId: () => string,
): Promise<number> {
  return db.transaction(async (tx) => {
    let restored = 0;
    for (const id of ids) {
      const result = await tx.run(
        `INSERT INTO notes (id, ${NOTE_COLUMNS})
         SELECT ?, text, COALESCE((SELECT id FROM categories WHERE id = trashed_notes.category_id), ?),
           created_at, updated_at, kind, due_date, completed_at,
           suggested_category, category_corrected_at, remind_at, pinned_at
         FROM trashed_notes WHERE id = ?`,
        [newId(), INBOX_CATEGORY_ID, id],
      );
      await tx.run('DELETE FROM trashed_notes WHERE id = ?', [id]);
      restored += result.changes;
    }
    return restored;
  });
}

/** Verilen notları kalıcı siler. Yalnız kullanıcının gördüğü kimlikler silinir. */
export async function deleteFromTrash(db: AppDatabase, ids: readonly string[]): Promise<void> {
  await db.transaction(async (tx) => {
    for (const id of ids) {
      await tx.run('DELETE FROM trashed_notes WHERE id = ?', [id]);
    }
  });
}

/** Süresi dolanları kalıcı siler (uygulama açılışında). */
export async function purgeTrash(db: SqlExecutor, now: Date): Promise<void> {
  await db.run('DELETE FROM trashed_notes WHERE trashed_at <= ?', [trashCutoff(now)]);
}
