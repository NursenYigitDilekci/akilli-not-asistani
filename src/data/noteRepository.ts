import { RECENT_NOTES_LIMIT, type Note, type NoteResult } from '../domain/note';
import { isBlankNoteText } from '../domain/noteInput';
import { matchesSearch, SEARCH_RESULT_LIMIT, searchTerms } from '../domain/search';
import type { AppDatabase, SqlExecutor } from './database';

type NoteRow = {
  id: string;
  text: string;
  category_id: string;
  category_name: string;
  created_at: string;
  updated_at: string;
};

const SELECT_NOTE = `
  SELECT n.id, n.text, n.category_id, c.name AS category_name, n.created_at, n.updated_at
  FROM notes n
  JOIN categories c ON c.id = n.category_id`;

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    text: row.text,
    categoryId: row.category_id,
    categoryName: row.category_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Son güncellenen notlar, en yenisi önce (D-11: son 10). */
export async function listRecentNotes(
  db: SqlExecutor,
  limit: number = RECENT_NOTES_LIMIT,
): Promise<Note[]> {
  const rows = await db.getAll<NoteRow>(
    `${SELECT_NOTE} ORDER BY n.updated_at DESC, n.id DESC LIMIT ?`,
    [limit],
  );
  return rows.map(toNote);
}

/** Bir kategorideki tüm notlar, en yenisi önce. */
export async function listNotesByCategory(db: SqlExecutor, categoryId: string): Promise<Note[]> {
  const rows = await db.getAll<NoteRow>(
    `${SELECT_NOTE} WHERE n.category_id = ? ORDER BY n.updated_at DESC, n.id DESC`,
    [categoryId],
  );
  return rows.map(toNote);
}

/**
 * Tüm notlarda metin araması (BL-19), en yenisi önce. Eşleştirme Türkçe harf kurallarıyla
 * uygulamada yapılır (SQLite `LIKE` «İ/ı»yı doğru karşılaştırmaz). Tek kullanıcılı yerel veri için
 * notların taranması yeterince hızlıdır.
 */
export async function searchNotes(
  db: SqlExecutor,
  query: string,
  limit: number = SEARCH_RESULT_LIMIT,
): Promise<Note[]> {
  const terms = searchTerms(query);
  if (terms.length === 0) {
    return [];
  }
  const rows = await db.getAll<NoteRow>(`${SELECT_NOTE} ORDER BY n.updated_at DESC, n.id DESC`);
  const found: Note[] = [];
  for (const row of rows) {
    if (matchesSearch(row.text, terms)) {
      found.push(toNote(row));
      if (found.length >= limit) {
        break;
      }
    }
  }
  return found;
}

export async function getNote(db: SqlExecutor, id: string): Promise<Note | null> {
  const row = await db.getFirst<NoteRow>(`${SELECT_NOTE} WHERE n.id = ?`, [id]);
  return row === null ? null : toNote(row);
}

/** Not metnini günceller (AC-07). Boş metin reddedilir. */
export async function updateNoteText(
  db: SqlExecutor,
  id: string,
  text: string,
  updatedAt: string,
): Promise<NoteResult> {
  if (isBlankNoteText(text)) {
    return { ok: false, error: 'empty' };
  }
  const result = await db.run('UPDATE notes SET text = ?, updated_at = ? WHERE id = ?', [
    text.trim(),
    updatedAt,
    id,
  ]);
  return result.changes > 0 ? { ok: true } : { ok: false, error: 'not_found' };
}

/** Notu başka kategoriye taşır (AC-09). Hedef kategori var olmalıdır. */
export async function moveNote(
  db: AppDatabase,
  id: string,
  categoryId: string,
  updatedAt: string,
): Promise<NoteResult> {
  return db.transaction(async (tx) => {
    const category = await tx.getFirst<{ id: string }>('SELECT id FROM categories WHERE id = ?', [
      categoryId,
    ]);
    if (category === null) {
      return { ok: false, error: 'category_not_found' } as const;
    }
    const result = await tx.run(
      'UPDATE notes SET category_id = ?, updated_at = ? WHERE id = ?',
      [categoryId, updatedAt, id],
    );
    return result.changes > 0 ? ({ ok: true } as const) : ({ ok: false, error: 'not_found' } as const);
  });
}

/** Notu kalıcı siler (AC-08). Zaten yoksa not_found döner. */
export async function deleteNote(db: SqlExecutor, id: string): Promise<NoteResult> {
  const result = await db.run('DELETE FROM notes WHERE id = ?', [id]);
  return result.changes > 0 ? { ok: true } : { ok: false, error: 'not_found' };
}

/**
 * Bir kategorideki notları toplu siler (Gelen Kutusu «Tümünü sil», AC-29).
 * Yalnız verilen kimlikler silinir: onay sırasında arka planda aynı kategoriye eklenen not
 * kullanıcının görmediği bir not olduğu için silinmez. Notu başka kategoriye taşınmış kimlik de
 * silinmez. Tek transaction: hepsi silinir ya da hiçbiri. Silinen not sayısını döner.
 */
export async function deleteNotesInCategory(
  db: AppDatabase,
  categoryId: string,
  noteIds: readonly string[],
): Promise<number> {
  if (noteIds.length === 0) {
    return 0;
  }
  return db.transaction(async (tx) => {
    let deleted = 0;
    for (const id of noteIds) {
      const result = await tx.run('DELETE FROM notes WHERE id = ? AND category_id = ?', [
        id,
        categoryId,
      ]);
      deleted += result.changes;
    }
    return deleted;
  });
}
