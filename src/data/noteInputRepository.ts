import {
  isBlankNoteText,
  type FailureReason,
  type NoteInput,
  type NoteInputStatus,
} from '../domain/noteInput';
import { matchesSearch, searchTerms } from '../domain/search';
import type { AppDatabase, SqlExecutor } from './database';
import { INBOX_CATEGORY_ID } from './schema';

type NoteInputRow = {
  id: string;
  raw_text: string;
  status: string;
  created_at: string;
  attempt_count: number;
  last_error: string | null;
};

const COLUMNS = 'id, raw_text, status, created_at, attempt_count, last_error';

const STATUSES: readonly NoteInputStatus[] = ['pending', 'processed', 'failed'];
const REASONS: readonly FailureReason[] = ['error', 'timeout', 'malformed'];

function toNoteInput(row: NoteInputRow): NoteInput {
  const status = STATUSES.find((s) => s === row.status);
  if (status === undefined) {
    throw new Error('Bilinmeyen giriş durumu.');
  }
  const lastError = REASONS.find((r) => r === row.last_error) ?? null;
  return {
    id: row.id,
    rawText: row.raw_text,
    status,
    createdAt: row.created_at,
    attemptCount: row.attempt_count,
    lastError,
  };
}

export type CreatePendingInputParams = {
  /** Cihazda bir kez üretilen kimlik. Aynı kimlikle tekrar kayıt mükerrer giriş oluşturmaz. */
  id: string;
  rawText: string;
  createdAt: string;
};

/**
 * Bekleyen girişi kalıcı kaydeder. Ham metin olduğu gibi saklanır.
 * Aynı kimlik zaten kayıtlıysa hiçbir şey eklenmez (çift dokunma, tekrar deneme; AC-15).
 */
export async function createPendingInput(
  db: SqlExecutor,
  { id, rawText, createdAt }: CreatePendingInputParams,
): Promise<void> {
  if (isBlankNoteText(rawText)) {
    throw new Error('Boş giriş kaydedilemez.');
  }
  await db.run(
    `INSERT INTO note_inputs (id, raw_text, status, created_at)
     VALUES (?, ?, 'pending', ?)
     ON CONFLICT(id) DO NOTHING`,
    [id, rawText, createdAt],
  );
}

/** Bekleyen girişler, en yenisi önce. */
export async function listPendingInputs(db: SqlExecutor): Promise<NoteInput[]> {
  const rows = await db.getAll<NoteInputRow>(
    `SELECT ${COLUMNS} FROM note_inputs
     WHERE status = 'pending'
     ORDER BY created_at DESC, id DESC`,
  );
  return rows.map(toNoteInput);
}

/** «İşlenemedi» girişleri, en yenisi önce (D-04). */
export async function listFailedInputs(db: SqlExecutor): Promise<NoteInput[]> {
  const rows = await db.getAll<NoteInputRow>(
    `SELECT ${COLUMNS} FROM note_inputs
     WHERE status = 'failed'
     ORDER BY created_at DESC, id DESC`,
  );
  return rows.map(toNoteInput);
}

/**
 * Henüz notlara ayrılmamış girişlerde (bekleyen ve işlenemedi) arama; en yenisi önce (ADR-031).
 * Eşleştirme not aramasıyla aynı Türkçe harf kurallarını kullanır.
 */
export async function searchOpenInputs(db: SqlExecutor, query: string): Promise<NoteInput[]> {
  const terms = searchTerms(query);
  if (terms.length === 0) {
    return [];
  }
  const rows = await db.getAll<NoteInputRow>(
    `SELECT ${COLUMNS} FROM note_inputs
     WHERE status IN ('pending', 'failed')
     ORDER BY created_at DESC, id DESC`,
  );
  return rows.filter((row) => matchesSearch(row.raw_text, terms)).map(toNoteInput);
}

/** Bekleyen girişler, en eskisi önce (testler ve sıralı işleme). */
export async function listPendingInputsOldestFirst(db: SqlExecutor): Promise<NoteInput[]> {
  const rows = await db.getAll<NoteInputRow>(
    `SELECT ${COLUMNS} FROM note_inputs
     WHERE status = 'pending'
     ORDER BY created_at ASC, id ASC`,
  );
  return rows.map(toNoteInput);
}

/** Şimdi işlenebilecek ilk bekleyen giriş (bekleme süresi dolmuş olanlar), en eskisi önce. */
export async function getNextProcessableInput(
  db: SqlExecutor,
  now: string,
): Promise<NoteInput | null> {
  const row = await db.getFirst<NoteInputRow>(
    `SELECT ${COLUMNS} FROM note_inputs
     WHERE status = 'pending' AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
     ORDER BY created_at ASC, id ASC
     LIMIT 1`,
    [now],
  );
  return row === null ? null : toNoteInput(row);
}

/** Bekleme süresi henüz dolmamış en yakın tekrar deneme zamanı; yoksa null. */
export async function getNextRetryAt(db: SqlExecutor, now: string): Promise<string | null> {
  const row = await db.getFirst<{ at: string | null }>(
    `SELECT MIN(next_attempt_at) AS at FROM note_inputs
     WHERE status = 'pending' AND next_attempt_at > ?`,
    [now],
  );
  return row?.at ?? null;
}

export type RecordFailureParams = {
  inputId: string;
  reason: FailureReason;
  now: string;
  maxAttempts: number;
  /** Başarısız deneme sayısına göre bekleme süresi (ms). */
  delayMs: (failedAttempts: number) => number;
};

export type RecordFailureResult =
  | { kind: 'retry'; attemptCount: number; nextAttemptAt: string }
  | { kind: 'failed'; attemptCount: number }
  /** Giriş silinmiş ya da artık bekleyen değil; hiçbir şey değişmedi. */
  | { kind: 'gone' };

/**
 * Başarısız denemeyi kaydeder (D-02, D-03):
 * - Bozuk yanıt → doğrudan «işlenemedi».
 * - Hata/zaman aşımı → sayaç artar; `maxAttempts`'a ulaşınca «işlenemedi», yoksa artan beklemeyle
 *   yeniden denenmek üzere bekler.
 */
export async function recordFailure(
  db: AppDatabase,
  { inputId, reason, now, maxAttempts, delayMs }: RecordFailureParams,
): Promise<RecordFailureResult> {
  const base = Date.parse(now);
  if (Number.isNaN(base)) {
    throw new Error('Geçersiz zaman.');
  }
  return db.transaction(async (tx) => {
    const row = await tx.getFirst<{ attempt_count: number }>(
      `SELECT attempt_count FROM note_inputs WHERE id = ? AND status = 'pending'`,
      [inputId],
    );
    if (row === null) {
      return { kind: 'gone' } as const;
    }
    const attemptCount = row.attempt_count + 1;
    if (reason === 'malformed' || attemptCount >= maxAttempts) {
      await tx.run(
        `UPDATE note_inputs
         SET status = 'failed', attempt_count = ?, last_error = ?, next_attempt_at = NULL
         WHERE id = ? AND status = 'pending'`,
        [attemptCount, reason, inputId],
      );
      return { kind: 'failed', attemptCount } as const;
    }
    const nextAttemptAt = new Date(base + delayMs(attemptCount)).toISOString();
    await tx.run(
      `UPDATE note_inputs
       SET attempt_count = ?, last_error = ?, next_attempt_at = ?
       WHERE id = ? AND status = 'pending'`,
      [attemptCount, reason, nextAttemptAt, inputId],
    );
    return { kind: 'retry', attemptCount, nextAttemptAt } as const;
  });
}

/**
 * «Tekrar dene» (D-04, AC-25): işlenemedi girişini sayaç sıfırlanmış bekleyen yapar.
 * Yalnız `failed` durumundaki giriş değişir; iki kez hızlı basmak tek etki üretir.
 */
export async function retryFailedInput(db: SqlExecutor, id: string): Promise<boolean> {
  const result = await db.run(
    `UPDATE note_inputs
     SET status = 'pending', attempt_count = 0, last_error = NULL, next_attempt_at = NULL
     WHERE id = ? AND status = 'failed'`,
    [id],
  );
  return result.changes > 0;
}

/**
 * «Not olarak kaydet» (D-04, AC-25): ham metni tek not olarak Gelen Kutusu'na yazar ve girişi
 * işlenmiş yapar; tek transaction. Giriş artık `failed` değilse hiçbir şey yazılmaz.
 */
export async function saveFailedInputAsNote(
  db: AppDatabase,
  { id, noteId, now }: { id: string; noteId: string; now: string },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const row = await tx.getFirst<{ raw_text: string }>(
      `SELECT raw_text FROM note_inputs WHERE id = ? AND status = 'failed'`,
      [id],
    );
    if (row === null) {
      return false;
    }
    await tx.run(
      `UPDATE note_inputs
       SET status = 'processed', processed_at = ?, next_attempt_at = NULL
       WHERE id = ? AND status = 'failed'`,
      [now, id],
    );
    await tx.run(
      'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [noteId, row.raw_text.trim(), INBOX_CATEGORY_ID, now, now],
    );
    return true;
  });
}

/**
 * Bekleyen veya işlenemedi girişini siler (D-01, D-04). İşlenmiş giriş buradan silinmez.
 * Silindiyse true, zaten yoksa false döner.
 */
export async function deleteOpenInput(db: SqlExecutor, id: string): Promise<boolean> {
  const result = await db.run(
    `DELETE FROM note_inputs WHERE id = ? AND status IN ('pending', 'failed')`,
    [id],
  );
  return result.changes > 0;
}

/**
 * D-07: işlenmiş girişlerin ham metnini saklama süresi dolunca siler. Notlara dokunmaz;
 * bekleyen ve işlenemedi girişleri süreyle silinmez. Silinen satır sayısını döndürür.
 */
export async function purgeProcessedInputs(
  db: SqlExecutor,
  now: string,
  retentionDays: number,
): Promise<number> {
  const base = Date.parse(now);
  if (Number.isNaN(base)) {
    throw new Error('Geçersiz zaman.');
  }
  const cutoff = new Date(base - retentionDays * 24 * 60 * 60 * 1000).toISOString();
  const result = await db.run(
    `DELETE FROM note_inputs WHERE status = 'processed' AND processed_at < ?`,
    [cutoff],
  );
  return result.changes;
}
