import { RECENT_NOTES_LIMIT, type Note, type NoteKind, type NoteResult } from '../domain/note';
import { isBlankNoteText } from '../domain/noteInput';
import { addDays, isDateKey, localDateKey } from '../domain/localDate';
import { isReminderAt, reminderDate } from '../domain/noteReminder';
import {
  RESURFACE_ENABLED_KEY,
  RESURFACE_HIDDEN_ON_KEY,
  RESURFACE_MIN_AGE_DAYS,
  resurfaceIndex,
} from '../domain/resurface';
import { matchesSearch, SEARCH_RESULT_LIMIT, searchTerms } from '../domain/search';
import type { AppDatabase, SqlExecutor } from './database';
import { INBOX_CATEGORY_ID } from './schema';
import { getSetting } from './settingsRepository';

type NoteRow = {
  id: string;
  text: string;
  category_id: string;
  category_name: string;
  category_color_index: number;
  created_at: string;
  updated_at: string;
  kind: string;
  due_date: string | null;
  completed_at: string | null;
  suggested_category: string | null;
  remind_at: string | null;
};

const SELECT_NOTE = `
  SELECT n.id, n.text, n.category_id, c.name AS category_name,
         c.color_index AS category_color_index, n.created_at, n.updated_at,
         n.kind, n.due_date, n.completed_at, n.suggested_category, n.remind_at
  FROM notes n
  JOIN categories c ON c.id = n.category_id`;

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    text: row.text,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryColorIndex: row.category_color_index,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    kind: row.kind === 'task' ? 'task' : 'note',
    dueDate: row.due_date,
    completedAt: row.completed_at,
    suggestedCategory: row.suggested_category,
    remindAt: row.remind_at,
  };
}

/**
 * Son güncellenen notlar, en yenisi önce (D-11: son 10). Açık görevler ana ekranda
 * «Yapılacaklar»da göründüğü için burada tekrar edilmez (ADR-018).
 */
export async function listRecentNotes(
  db: SqlExecutor,
  limit: number = RECENT_NOTES_LIMIT,
): Promise<Note[]> {
  const rows = await db.getAll<NoteRow>(
    `${SELECT_NOTE}
     WHERE NOT (n.kind = 'task' AND n.completed_at IS NULL)
     ORDER BY n.updated_at DESC, n.id DESC LIMIT ?`,
    [limit],
  );
  return rows.map(toNote);
}

/** Açık görevler (BL-03/05): tarihi olanlar en yakın önce, tarihsizler sonda ve en yeni önce. */
export async function listOpenTasks(db: SqlExecutor): Promise<Note[]> {
  const rows = await db.getAll<NoteRow>(
    `${SELECT_NOTE}
     WHERE n.kind = 'task' AND n.completed_at IS NULL
     ORDER BY n.due_date IS NULL, n.due_date, n.created_at DESC, n.id DESC`,
  );
  return rows.map(toNote);
}

/**
 * Notun türünü değiştirir (BL-03). Göreve dönüşen not açık başlar; nota dönüşen görevin tamamlanma
 * bilgisi ve hatırlatması silinir. Kullanıcının elle yaptığı değişikliktir; arka plan işlemi bunu ezmez.
 */
export async function setNoteKind(
  db: SqlExecutor,
  id: string,
  kind: NoteKind,
  updatedAt: string,
): Promise<NoteResult> {
  const result = await db.run(
    `UPDATE notes SET kind = ?, completed_at = NULL,
       remind_at = CASE WHEN ? = 'task' THEN remind_at END, updated_at = ?
     WHERE id = ?`,
    [kind, kind, updatedAt, id],
  );
  return result.changes > 0 ? { ok: true } : { ok: false, error: 'not_found' };
}

/** Tarih koyar veya kaldırır (`null`) (BL-05). Tarih `YYYY-MM-DD` ve gerçek bir gün olmalı. */
export async function setNoteDueDate(
  db: SqlExecutor,
  id: string,
  dueDate: string | null,
  updatedAt: string,
): Promise<NoteResult> {
  if (dueDate !== null && !isDateKey(dueDate)) {
    return { ok: false, error: 'invalid_date' };
  }
  const result = await db.run('UPDATE notes SET due_date = ?, updated_at = ? WHERE id = ?', [
    dueDate,
    updatedAt,
    id,
  ]);
  return result.changes > 0 ? { ok: true } : { ok: false, error: 'not_found' };
}

/**
 * Göreve gün ve saatli hatırlatma koyar veya kaldırır (`null`) (BL-21). Zaman gelecekte olmalı.
 * Bildirimi kurmak çağıranın işidir (`syncNoteReminders`).
 */
export async function setNoteReminder(
  db: AppDatabase,
  id: string,
  remindAt: string | null,
  now: Date,
): Promise<NoteResult> {
  if (remindAt !== null) {
    if (!isReminderAt(remindAt)) {
      return { ok: false, error: 'invalid_date' };
    }
    if (reminderDate(remindAt).getTime() <= now.getTime()) {
      return { ok: false, error: 'past_reminder' };
    }
  }
  return db.transaction(async (tx) => {
    const row = await tx.getFirst<{ kind: string }>('SELECT kind FROM notes WHERE id = ?', [id]);
    if (row === null) {
      return { ok: false, error: 'not_found' } as const;
    }
    if (row.kind !== 'task') {
      return { ok: false, error: 'not_task' } as const;
    }
    await tx.run('UPDATE notes SET remind_at = ?, updated_at = ? WHERE id = ?', [
      remindAt,
      now.toISOString(),
      id,
    ]);
    return { ok: true } as const;
  });
}

/** Açık görevlerin hatırlatmaları (geçmiş olanlar dahil; plan onları eler). */
export async function listReminders(
  db: SqlExecutor,
): Promise<{ id: string; remindAt: string }[]> {
  const rows = await db.getAll<{ id: string; remind_at: string }>(
    `SELECT id, remind_at FROM notes
     WHERE kind = 'task' AND completed_at IS NULL AND remind_at IS NOT NULL`,
  );
  return rows.map((row) => ({ id: row.id, remindAt: row.remind_at }));
}

/**
 * Görevi tamamlar veya yeniden açar (BL-04). Yalnız görevler; tekrar çağrı etkisizdir
 * (tamamlanma zamanı ilk dokunuştaki kalır).
 */
export async function setTaskCompleted(
  db: AppDatabase,
  id: string,
  completed: boolean,
  now: string,
): Promise<NoteResult> {
  return db.transaction(async (tx) => {
    const row = await tx.getFirst<{ kind: string; completed_at: string | null }>(
      'SELECT kind, completed_at FROM notes WHERE id = ?',
      [id],
    );
    if (row === null) {
      return { ok: false, error: 'not_found' } as const;
    }
    if (row.kind !== 'task') {
      return { ok: false, error: 'not_task' } as const;
    }
    if (completed === (row.completed_at !== null)) {
      return { ok: true } as const;
    }
    await tx.run('UPDATE notes SET completed_at = ?, updated_at = ? WHERE id = ?', [
      completed ? now : null,
      now,
      id,
    ]);
    return { ok: true } as const;
  });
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

export type ResurfacedNote = { note: Note; ageDays: number };

/**
 * Bugün yeniden gösterilecek eski not (BL-18). Kapalıysa, bugün gizlendiyse veya uygun not yoksa
 * `null`. Adaylar: en az `RESURFACE_MIN_AGE_DAYS` gün önce oluşturulmuş, tamamlanmamış notlar.
 * Seçim gün boyunca aynıdır (notlar değişmedikçe).
 */
export async function getResurfacedNote(
  db: SqlExecutor,
  now: Date,
): Promise<ResurfacedNote | null> {
  const today = localDateKey(now);
  if ((await getSetting(db, RESURFACE_ENABLED_KEY)) === '0') {
    return null;
  }
  if ((await getSetting(db, RESURFACE_HIDDEN_ON_KEY)) === today) {
    return null;
  }
  // Yerel gün başlangıcından geriye sayılır; oluşturma zamanı ISO (UTC) olarak saklıdır.
  const [y, m, d] = addDays(today, -RESURFACE_MIN_AGE_DAYS).split('-').map(Number);
  const cutoff = new Date(y, m - 1, d + 1).toISOString();
  const rows = await db.getAll<NoteRow>(
    `${SELECT_NOTE} WHERE n.created_at < ? AND n.completed_at IS NULL ORDER BY n.id`,
    [cutoff],
  );
  const index = resurfaceIndex(today, rows.length);
  if (index === null) {
    return null;
  }
  const note = toNote(rows[index]);
  const created = new Date(note.createdAt);
  const ageDays = Math.max(
    RESURFACE_MIN_AGE_DAYS,
    Math.round((now.getTime() - created.getTime()) / 86_400_000),
  );
  return { note, ageDays };
}

/** Verilen notlar, verilen sırayla; silinmiş olanlar atlanır (Yaz'daki «Az önce eklenenler»). */
export async function listNotesByIds(db: SqlExecutor, ids: readonly string[]): Promise<Note[]> {
  const notes: Note[] = [];
  for (const id of ids) {
    const note = await getNote(db, id);
    if (note !== null) {
      notes.push(note);
    }
  }
  return notes;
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

/**
 * Notu başka kategoriye taşır (AC-09). Hedef kategori var olmalıdır. Elle taşıma bir düzeltmedir:
 * zamanı kaydedilir (BL-08) ve AI önerisi artık gereksiz olduğu için silinir (BL-07).
 */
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
      `UPDATE notes
       SET category_id = ?, updated_at = ?, category_corrected_at = ?, suggested_category = NULL
       WHERE id = ?`,
      [categoryId, updatedAt, updatedAt, id],
    );
    return result.changes > 0
      ? ({ ok: true } as const)
      : ({ ok: false, error: 'not_found' } as const);
  });
}

/** AI'ya gönderilen en fazla düzeltme örneği ve örnek metnin en fazla uzunluğu (BL-08). */
export const CORRECTION_EXAMPLE_LIMIT = 10;
export const CORRECTION_EXAMPLE_MAX_LENGTH = 300;

export type CorrectionExampleRow = { text: string; categoryId: string };

/**
 * Kullanıcının elle taşıdığı son notlar (BL-08): en yeni düzeltme önce. Gelen Kutusu'na taşıma ve
 * uzun metinler örnek olmaz. Not silinirse örnek de kalmaz; metin düzenlendiyse güncel hali gider.
 */
export async function listCorrectionExamples(
  db: SqlExecutor,
  limit: number = CORRECTION_EXAMPLE_LIMIT,
): Promise<CorrectionExampleRow[]> {
  const rows = await db.getAll<{ text: string; category_id: string }>(
    `SELECT n.text, n.category_id
     FROM notes n
     JOIN categories c ON c.id = n.category_id
     WHERE n.category_corrected_at IS NOT NULL AND c.is_inbox = 0 AND length(n.text) <= ?
     ORDER BY n.category_corrected_at DESC, n.id DESC
     LIMIT ?`,
    [CORRECTION_EXAMPLE_MAX_LENGTH, limit],
  );
  return rows.map((row) => ({ text: row.text, categoryId: row.category_id }));
}

/** «Geri al» için silinen notun içeriği. Yalnız bellekte tutulur; çubuk kapanınca unutulur. */
export type DeletedNote = {
  text: string;
  category_id: string;
  created_at: string;
  updated_at: string;
  kind: string;
  due_date: string | null;
  completed_at: string | null;
  suggested_category: string | null;
  category_corrected_at: string | null;
  remind_at: string | null;
};

/** Notu siler ve içeriğini döner; not yoksa (veya verilen kategoride değilse) `null`. */
async function takeNote(
  tx: SqlExecutor,
  id: string,
  categoryId?: string,
): Promise<DeletedNote | null> {
  const row = await tx.getFirst<DeletedNote>(
    `SELECT text, category_id, created_at, updated_at, kind, due_date, completed_at,
            suggested_category, category_corrected_at, remind_at
     FROM notes WHERE id = ?`,
    [id],
  );
  if (row === null || (categoryId !== undefined && row.category_id !== categoryId)) {
    return null;
  }
  await tx.run('DELETE FROM notes WHERE id = ?', [id]);
  return row;
}

/** Notu siler (AC-08). Zaten yoksa `null` döner. */
export async function deleteNote(db: AppDatabase, id: string): Promise<DeletedNote | null> {
  return db.transaction((tx) => takeNote(tx, id));
}

/**
 * Silinen notları geri getirir (ADR-031). Yeni kimlikle yazılır: eşitlemede silme her zaman
 * kazandığı için (ADR-021) eski kimlik bir daha kullanılmaz. Kategori bu arada silindiyse not
 * Gelen Kutusu'na döner. Tek transaction.
 */
export async function restoreNotes(
  db: AppDatabase,
  notes: readonly DeletedNote[],
  newId: () => string,
): Promise<void> {
  await db.transaction(async (tx) => {
    for (const note of notes) {
      const category = await tx.getFirst<{ id: string }>('SELECT id FROM categories WHERE id = ?', [
        note.category_id,
      ]);
      await tx.run(
        `INSERT INTO notes (id, text, category_id, created_at, updated_at, kind, due_date,
           completed_at, suggested_category, category_corrected_at, remind_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newId(),
          note.text,
          category?.id ?? INBOX_CATEGORY_ID,
          note.created_at,
          note.updated_at,
          note.kind,
          note.due_date,
          note.completed_at,
          note.suggested_category,
          note.category_corrected_at,
          note.remind_at,
        ],
      );
    }
  });
}

/**
 * Verilen notları toplu siler (Notlar → Son notlar «Tümünü sil»). Yalnız kullanıcının onayladığı
 * kimlikler silinir; onay sırasında eklenen not silinmez. Tek transaction. Silinenleri döner.
 */
export async function deleteNotesByIds(
  db: AppDatabase,
  noteIds: readonly string[],
): Promise<DeletedNote[]> {
  return takeNotes(db, noteIds);
}

async function takeNotes(
  db: AppDatabase,
  noteIds: readonly string[],
  categoryId?: string,
): Promise<DeletedNote[]> {
  if (noteIds.length === 0) {
    return [];
  }
  return db.transaction(async (tx) => {
    const deleted: DeletedNote[] = [];
    for (const id of noteIds) {
      const note = await takeNote(tx, id, categoryId);
      if (note !== null) {
        deleted.push(note);
      }
    }
    return deleted;
  });
}

/**
 * Bir kategorideki notları toplu siler (Gelen Kutusu «Tümünü sil», AC-29).
 * Yalnız verilen kimlikler silinir: onay sırasında arka planda aynı kategoriye eklenen not
 * kullanıcının görmediği bir not olduğu için silinmez. Notu başka kategoriye taşınmış kimlik de
 * silinmez. Tek transaction: hepsi silinir ya da hiçbiri. Silinenleri döner.
 */
export async function deleteNotesInCategory(
  db: AppDatabase,
  categoryId: string,
  noteIds: readonly string[],
): Promise<DeletedNote[]> {
  return takeNotes(db, noteIds, categoryId);
}
