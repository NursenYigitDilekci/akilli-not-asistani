import { isBlankNoteText, type NoteInput } from '../domain/noteInput';
import type { SqlExecutor } from './database';

type NoteInputRow = {
  id: string;
  raw_text: string;
  status: string;
  created_at: string;
};

function toNoteInput(row: NoteInputRow): NoteInput {
  if (row.status !== 'pending' && row.status !== 'processed') {
    throw new Error('Bilinmeyen giriş durumu.');
  }
  return { id: row.id, rawText: row.raw_text, status: row.status, createdAt: row.created_at };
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
    `SELECT id, raw_text, status, created_at FROM note_inputs
     WHERE status = 'pending'
     ORDER BY created_at DESC, id DESC`,
  );
  return rows.map(toNoteInput);
}

/** İşlenecek bekleyen girişler, en eskisi önce (kayıt sırasıyla işlenir). */
export async function listPendingInputsOldestFirst(db: SqlExecutor): Promise<NoteInput[]> {
  const rows = await db.getAll<NoteInputRow>(
    `SELECT id, raw_text, status, created_at FROM note_inputs
     WHERE status = 'pending'
     ORDER BY created_at ASC, id ASC`,
  );
  return rows.map(toNoteInput);
}

/** Bekleyen girişi siler. Silindiyse true, zaten yoksa false döner. */
export async function deletePendingInput(db: SqlExecutor, id: string): Promise<boolean> {
  const result = await db.run(`DELETE FROM note_inputs WHERE id = ? AND status = 'pending'`, [id]);
  return result.changes > 0;
}
