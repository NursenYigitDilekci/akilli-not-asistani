import { THEME_PREFERENCE_KEY } from '../domain/themePreference';
import type { AppDatabase } from './database';

/**
 * Bu cihazdaki tüm kullanıcı verisini siler (hesap silme veya «cihazdan da sil» seçimi; BL-09).
 * Notlar, çöp kutusu, girişler, kullanıcı kategorileri, eşitleme durumu ve ayarlar gider; Gelen Kutusu ve tema
 * seçimi kalır. Tek transaction: hepsi silinir ya da hiçbiri. Geri alınamaz — çağıran onay alır.
 */
export async function wipeLocalData(db: AppDatabase): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.run('DELETE FROM notes');
    await tx.run('DELETE FROM trashed_notes');
    await tx.run('DELETE FROM note_inputs');
    await tx.run('DELETE FROM categories WHERE is_inbox = 0');
    await tx.run('DELETE FROM app_settings WHERE key <> ?', [THEME_PREFERENCE_KEY]);
    for (const table of LOCAL_SYNC_TABLES) {
      const exists = await tx.getFirst<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
        [table],
      );
      if (exists !== null) {
        // Tablo adı sabit listeden gelir; kullanıcı girdisi değildir.
        await tx.run(`DELETE FROM ${table}`);
      }
    }
  });
}

/** Eşitleme altyapısının yerel tabloları (migration 6). */
export const LOCAL_SYNC_TABLES = ['sync_outbox', 'sync_tombstones', 'sync_state'] as const;
