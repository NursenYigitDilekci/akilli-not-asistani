import type { AppDatabase, SqlExecutor } from './database';

/** Sistem Gelen Kutusu'nun sabit kimliği. Kullanıcı kategorileri UUID kullanır. */
export const INBOX_CATEGORY_ID = 'inbox';
export const INBOX_CATEGORY_NAME = 'Gelen Kutusu';

type Migration = {
  version: number;
  up: (tx: SqlExecutor, now: string) => Promise<void>;
};

/**
 * Sıralı şema değişiklikleri. Yayınlanmış bir migration değiştirilmez;
 * değişiklik her zaman yeni sürüm olarak eklenir.
 */
const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    up: async (tx, now) => {
      await tx.exec(`
        CREATE TABLE categories (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL CHECK (length(trim(name)) > 0),
          name_key TEXT NOT NULL UNIQUE,
          is_inbox INTEGER NOT NULL DEFAULT 0 CHECK (is_inbox IN (0, 1)),
          created_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX idx_categories_single_inbox ON categories(is_inbox) WHERE is_inbox = 1;

        CREATE TABLE notes (
          id TEXT PRIMARY KEY NOT NULL,
          text TEXT NOT NULL CHECK (length(trim(text)) > 0),
          category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX idx_notes_category ON notes(category_id);
        CREATE INDEX idx_notes_updated ON notes(updated_at);

        CREATE TABLE note_inputs (
          id TEXT PRIMARY KEY NOT NULL,
          raw_text TEXT NOT NULL CHECK (length(trim(raw_text)) > 0),
          status TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
      `);
      // Gelen Kutusu ad anahtarı UNIQUE olduğu için kullanıcı aynı adla kategori oluşturamaz.
      await tx.run(
        'INSERT INTO categories (id, name, name_key, is_inbox, created_at) VALUES (?, ?, ?, 1, ?)',
        [INBOX_CATEGORY_ID, INBOX_CATEGORY_NAME, 'gelen kutusu', now],
      );
    },
  },
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

export async function getSchemaVersion(db: SqlExecutor): Promise<number> {
  const row = await db.getFirst<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/**
 * Eksik migration'ları sırayla uygular. Her sürüm kendi transaction'ındadır;
 * yarıda kalan bir sürüm hiç uygulanmamış sayılır ve sonraki açılışta tekrar denenir.
 */
export async function migrate(
  db: AppDatabase,
  now: () => string = () => new Date().toISOString(),
): Promise<void> {
  const current = await getSchemaVersion(db);
  if (current > LATEST_SCHEMA_VERSION) {
    throw new Error(
      `Veritabanı sürümü (${current}) uygulamanın bildiği sürümden (${LATEST_SCHEMA_VERSION}) yeni.`,
    );
  }

  for (const migration of MIGRATIONS) {
    if (migration.version <= current) {
      continue;
    }
    await db.transaction(async (tx) => {
      await migration.up(tx, now());
      // PRAGMA parametre kabul etmez; sürüm sabit bir tamsayıdır, kullanıcı girdisi değildir.
      await tx.exec(`PRAGMA user_version = ${migration.version}`);
    });
  }
}
