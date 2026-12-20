import { AI_CONSENT_KEY, isConsentValue } from '../domain/aiConsent';
import type { SqlExecutor } from './database';
import { getSetting, setSetting } from './settingsRepository';

/** AI'ya veri gönderim onayı verildi mi (BL-13)? */
export async function hasAiConsent(db: SqlExecutor): Promise<boolean> {
  return isConsentValue(await getSetting(db, AI_CONSENT_KEY));
}

/** Onayın verildiği zaman; yoksa null. */
export async function getAiConsentAt(db: SqlExecutor): Promise<string | null> {
  const value = await getSetting(db, AI_CONSENT_KEY);
  return isConsentValue(value) ? value : null;
}

/** Onay verir (`at` ISO zamanı) veya geri alır (`null`). */
export async function setAiConsent(db: SqlExecutor, at: string | null): Promise<void> {
  if (at === null) {
    await db.run('DELETE FROM app_settings WHERE key = ?', [AI_CONSENT_KEY]);
    return;
  }
  await setSetting(db, AI_CONSENT_KEY, at);
}
