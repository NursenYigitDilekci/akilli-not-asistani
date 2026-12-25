import type { SqlExecutor } from './database';

/** Küçük anahtar–değer ayarları (migration 4). Yaz alanının taslağı dışında (`draftRepository`) değerler kullanıcı metni içermez. */
export async function getSetting(db: SqlExecutor, key: string): Promise<string | null> {
  const row = await db.getFirst<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [
    key,
  ]);
  return row?.value ?? null;
}

export async function setSetting(db: SqlExecutor, key: string, value: string): Promise<void> {
  await db.run(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}
