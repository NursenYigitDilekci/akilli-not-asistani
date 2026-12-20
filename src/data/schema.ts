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
  {
    // P2: işlenmiş giriş durumu ve işlem zamanı (D-07 temizliği P3'te bu alanı kullanır).
    // SQLite mevcut sütuna CHECK ekleyemediği için tablo yeniden kurulur; veriler kopyalanır.
    version: 2,
    up: async (tx) => {
      await tx.exec(`
        CREATE TABLE note_inputs_v2 (
          id TEXT PRIMARY KEY NOT NULL,
          raw_text TEXT NOT NULL CHECK (length(trim(raw_text)) > 0),
          status TEXT NOT NULL CHECK (status IN ('pending', 'processed')),
          created_at TEXT NOT NULL,
          processed_at TEXT,
          CHECK ((status = 'pending') = (processed_at IS NULL))
        );
        INSERT INTO note_inputs_v2 (id, raw_text, status, created_at, processed_at)
          SELECT id, raw_text, 'pending', created_at, NULL FROM note_inputs;
        DROP TABLE note_inputs;
        ALTER TABLE note_inputs_v2 RENAME TO note_inputs;
        CREATE INDEX idx_note_inputs_status ON note_inputs(status, created_at);
      `);
    },
  },
  {
    // P3: «işlenemedi» durumu, otomatik deneme sayacı, sonraki deneme zamanı, son hata nedeni
    // (D-02, D-04; ADR-015). Hata nedeni yalnız sabit bir koddur; kullanıcı verisi içermez.
    version: 3,
    up: async (tx) => {
      await tx.exec(`
        CREATE TABLE note_inputs_v3 (
          id TEXT PRIMARY KEY NOT NULL,
          raw_text TEXT NOT NULL CHECK (length(trim(raw_text)) > 0),
          status TEXT NOT NULL CHECK (status IN ('pending', 'processed', 'failed')),
          created_at TEXT NOT NULL,
          processed_at TEXT,
          attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
          next_attempt_at TEXT,
          last_error TEXT CHECK (last_error IS NULL OR last_error IN ('error', 'timeout', 'malformed')),
          CHECK ((status = 'processed') = (processed_at IS NOT NULL)),
          CHECK (status = 'pending' OR next_attempt_at IS NULL)
        );
        INSERT INTO note_inputs_v3 (id, raw_text, status, created_at, processed_at)
          SELECT id, raw_text, status, created_at, processed_at FROM note_inputs;
        DROP TABLE note_inputs;
        ALTER TABLE note_inputs_v3 RENAME TO note_inputs;
        CREATE INDEX idx_note_inputs_status ON note_inputs(status, created_at);
      `);
    },
  },
  {
    // 20.12.2026 genişlemesi (ADR-018): not türü (not/görev, BL-03), tamamlanma (BL-04), tarih
    // (BL-05) ve küçük ayar tablosu (BL-18). Mevcut notlar «not» olur; tarih ve tamamlanma boştur.
    // `due_date` cihazın yerel tarihi (YYYY-MM-DD); saat yok. `completed_at` yalnız görevlerde dolu
    // olur (uygulama kuralı; SQLite ALTER ile sütunlar arası CHECK eklenemez).
    version: 4,
    up: async (tx) => {
      await tx.exec(`
        ALTER TABLE notes ADD COLUMN kind TEXT NOT NULL DEFAULT 'note' CHECK (kind IN ('note', 'task'));
        ALTER TABLE notes ADD COLUMN due_date TEXT CHECK (due_date IS NULL OR due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
        ALTER TABLE notes ADD COLUMN completed_at TEXT;
        CREATE INDEX idx_notes_open_tasks ON notes(kind, completed_at, due_date);

        CREATE TABLE app_settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `);
    },
  },
  {
    // AI kategori önerisi (BL-07) ve düzeltmelerden öğrenme (BL-08). `suggested_category` yalnız
    // Gelen Kutusu'ndaki notta anlamlıdır; not taşınınca silinir. `category_corrected_at` kullanıcı
    // notu elle taşıdığında dolar; son düzeltmeler AI'ya örnek olarak gönderilir.
    version: 5,
    up: async (tx) => {
      await tx.exec(`
        ALTER TABLE notes ADD COLUMN suggested_category TEXT CHECK (suggested_category IS NULL OR length(trim(suggested_category)) > 0);
        ALTER TABLE notes ADD COLUMN category_corrected_at TEXT;
        CREATE INDEX idx_notes_corrected ON notes(category_corrected_at) WHERE category_corrected_at IS NOT NULL;
      `);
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
  /** Yalnız testler için: eski sürümden yükseltmeyi denemek üzere ara sürümde durur. */
  targetVersion: number = LATEST_SCHEMA_VERSION,
): Promise<void> {
  const current = await getSchemaVersion(db);
  if (current > LATEST_SCHEMA_VERSION) {
    throw new Error(
      `Veritabanı sürümü (${current}) uygulamanın bildiği sürümden (${LATEST_SCHEMA_VERSION}) yeni.`,
    );
  }

  for (const migration of MIGRATIONS) {
    if (migration.version <= current || migration.version > targetVersion) {
      continue;
    }
    await db.transaction(async (tx) => {
      await migration.up(tx, now());
      // PRAGMA parametre kabul etmez; sürüm sabit bir tamsayıdır, kullanıcı girdisi değildir.
      await tx.exec(`PRAGMA user_version = ${migration.version}`);
    });
  }
}
