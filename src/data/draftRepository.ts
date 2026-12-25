import type { AppDatabase, SqlExecutor } from './database';
import { createPendingInput, type CreatePendingInputParams } from './noteInputRepository';
import { getSetting, setSetting } from './settingsRepository';

/**
 * Yaz alanındaki henüz kaydedilmemiş metin (ADR-031). Android arka plandaki uygulamayı kapatabilir;
 * taslak bu yüzden cihazda saklanır. Eşitlenmez, dışa aktarılmaz, AI'ya gönderilmez.
 */
const DRAFT_KEY = 'capture_draft';

export async function getDraft(db: SqlExecutor): Promise<string> {
  return (await getSetting(db, DRAFT_KEY)) ?? '';
}

export async function saveDraft(db: SqlExecutor, text: string): Promise<void> {
  if (text.length === 0) {
    await db.run('DELETE FROM app_settings WHERE key = ?', [DRAFT_KEY]);
    return;
  }
  await setSetting(db, DRAFT_KEY, text);
}

/** Girişi kaydeder ve taslağı siler; tek transaction, metin iki yerde birden kalmaz. */
export async function createPendingInputFromDraft(
  db: AppDatabase,
  params: CreatePendingInputParams,
): Promise<void> {
  await db.transaction(async (tx) => {
    await createPendingInput(tx, params);
    await saveDraft(tx, '');
  });
}
