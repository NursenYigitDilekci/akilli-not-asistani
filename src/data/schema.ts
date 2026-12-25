import type { AppDatabase, SqlExecutor } from './database';

/** Sistem Gelen Kutusu'nun sabit kimliği. Kullanıcı kategorileri UUID kullanır. */
export const INBOX_CATEGORY_ID = 'inbox';
/** Kullanıcının gördüğü ad (ADR-032). Kodda ve belgelerde bölümün iç adı «Gelen Kutusu» olarak kalır. */
export const INBOX_CATEGORY_NAME = 'Kategorisiz';
const INBOX_NAME_KEY = 'kategorisiz';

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
        [INBOX_CATEGORY_ID, 'Gelen Kutusu', 'gelen kutusu', now],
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
  {
    // Bulut eşitleme (BL-11, ADR-021). Her not ve kategori, son değişiklik zamanını (`modified_at`,
    // «son yazan kazanır» için) taşır. Değişiklikler tetikleyicilerle `sync_outbox`'a, silinenler
    // `sync_tombstones`'a yazılır; eşitleme kapalıyken de tutulur ki sonradan açıldığında silinen
    // kayıt buluttan geri gelmesin. Uzaktan gelen kayıt uygulanırken `sync_state.applying` bayrağı
    // tetikleyicileri susturur. Gelen Kutusu sabit kimliklidir ve eşitlenmez. Güncellemede zaman
    // önceki değerden en az 2 ms ileri gider: başka cihazdan gelmiş (saati ileri) bir değişiklikten
    // sonra yapılan yerel düzenleme yine «daha yeni» sayılır.
    version: 6,
    up: async (tx) => {
      await tx.exec(`
        ALTER TABLE categories ADD COLUMN modified_at TEXT;
        ALTER TABLE notes ADD COLUMN modified_at TEXT;
        UPDATE categories SET modified_at = created_at;
        UPDATE notes SET modified_at = updated_at;

        CREATE TABLE sync_state (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
        CREATE TABLE sync_outbox (
          entity TEXT NOT NULL CHECK (entity IN ('category', 'note')),
          row_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          PRIMARY KEY (entity, row_id)
        );
        CREATE TABLE sync_tombstones (
          entity TEXT NOT NULL CHECK (entity IN ('category', 'note')),
          row_id TEXT NOT NULL,
          deleted_at TEXT NOT NULL,
          PRIMARY KEY (entity, row_id)
        );

        CREATE TRIGGER trg_notes_sync_insert AFTER INSERT ON notes
        WHEN NOT EXISTS (SELECT 1 FROM sync_state WHERE key = 'applying')
        BEGIN
          UPDATE notes SET modified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
          INSERT INTO sync_outbox (entity, row_id, seq)
            VALUES ('note', NEW.id, (SELECT COALESCE(MAX(seq), 0) + 1 FROM sync_outbox))
            ON CONFLICT (entity, row_id) DO UPDATE SET seq = excluded.seq;
        END;

        CREATE TRIGGER trg_notes_sync_update AFTER UPDATE ON notes
        WHEN NEW.modified_at IS OLD.modified_at
          AND NOT EXISTS (SELECT 1 FROM sync_state WHERE key = 'applying')
        BEGIN
          UPDATE notes SET modified_at = strftime('%Y-%m-%dT%H:%M:%fZ',
            max(julianday('now'), COALESCE(julianday(OLD.modified_at) + 2 / 86400000.0, 0)))
          WHERE id = NEW.id;
          INSERT INTO sync_outbox (entity, row_id, seq)
            VALUES ('note', NEW.id, (SELECT COALESCE(MAX(seq), 0) + 1 FROM sync_outbox))
            ON CONFLICT (entity, row_id) DO UPDATE SET seq = excluded.seq;
        END;

        CREATE TRIGGER trg_notes_sync_delete AFTER DELETE ON notes
        WHEN NOT EXISTS (SELECT 1 FROM sync_state WHERE key = 'applying')
        BEGIN
          INSERT OR REPLACE INTO sync_tombstones (entity, row_id, deleted_at)
            VALUES ('note', OLD.id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
          INSERT INTO sync_outbox (entity, row_id, seq)
            VALUES ('note', OLD.id, (SELECT COALESCE(MAX(seq), 0) + 1 FROM sync_outbox))
            ON CONFLICT (entity, row_id) DO UPDATE SET seq = excluded.seq;
        END;

        CREATE TRIGGER trg_categories_sync_insert AFTER INSERT ON categories
        WHEN NEW.is_inbox = 0 AND NOT EXISTS (SELECT 1 FROM sync_state WHERE key = 'applying')
        BEGIN
          UPDATE categories SET modified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
          INSERT INTO sync_outbox (entity, row_id, seq)
            VALUES ('category', NEW.id, (SELECT COALESCE(MAX(seq), 0) + 1 FROM sync_outbox))
            ON CONFLICT (entity, row_id) DO UPDATE SET seq = excluded.seq;
        END;

        CREATE TRIGGER trg_categories_sync_update AFTER UPDATE ON categories
        WHEN NEW.is_inbox = 0 AND NEW.modified_at IS OLD.modified_at
          AND NOT EXISTS (SELECT 1 FROM sync_state WHERE key = 'applying')
        BEGIN
          UPDATE categories SET modified_at = strftime('%Y-%m-%dT%H:%M:%fZ',
            max(julianday('now'), COALESCE(julianday(OLD.modified_at) + 2 / 86400000.0, 0)))
          WHERE id = NEW.id;
          INSERT INTO sync_outbox (entity, row_id, seq)
            VALUES ('category', NEW.id, (SELECT COALESCE(MAX(seq), 0) + 1 FROM sync_outbox))
            ON CONFLICT (entity, row_id) DO UPDATE SET seq = excluded.seq;
        END;

        CREATE TRIGGER trg_categories_sync_delete AFTER DELETE ON categories
        WHEN OLD.is_inbox = 0 AND NOT EXISTS (SELECT 1 FROM sync_state WHERE key = 'applying')
        BEGIN
          INSERT OR REPLACE INTO sync_tombstones (entity, row_id, deleted_at)
            VALUES ('category', OLD.id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
          INSERT INTO sync_outbox (entity, row_id, seq)
            VALUES ('category', OLD.id, (SELECT COALESCE(MAX(seq), 0) + 1 FROM sync_outbox))
            ON CONFLICT (entity, row_id) DO UPDATE SET seq = excluded.seq;
        END;
      `);
    },
  },
  {
    // Kategori rengi saklanır (ADR-027): kimlik özetinden üretilen renkler sık çakışıyordu. Renk
    // yalnız bu cihazın görünümüdür, eşitlenmez; mevcut kategorilere oluşturulma sırasıyla verilir.
    // Tetikleyiciler susturulur ki migration kategorileri «yeni değişmiş» gibi göstermesin.
    version: 7,
    up: async (tx) => {
      await tx.exec(`
        ALTER TABLE categories ADD COLUMN color_index INTEGER NOT NULL DEFAULT 0 CHECK (color_index >= 0);
        INSERT OR REPLACE INTO sync_state (key, value) VALUES ('applying', '1');
        UPDATE categories SET color_index = (
          SELECT COUNT(*) FROM categories AS older
          WHERE older.is_inbox = 0
            AND (older.created_at < categories.created_at
              OR (older.created_at = categories.created_at AND older.id < categories.id))
        ) % 8
        WHERE is_inbox = 0;
        DELETE FROM sync_state WHERE key = 'applying';
      `);
    },
  },
  {
    // Tek görev için gün ve saatli hatırlatma (BL-21, ADR-028): yerel saat, `YYYY-MM-DDTHH:MM`.
    version: 8,
    up: async (tx) => {
      await tx.exec(`
        ALTER TABLE notes ADD COLUMN remind_at TEXT CHECK (
          remind_at IS NULL OR
          remind_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]'
        );
      `);
    },
  },
  {
    // İlk kullanım göstergeleri (ADR-030): uygulamayı zaten kullanan kişiye «Başlarken» kartı ve
    // ipuçları gösterilmez. Şema değişmez; yeni kurulumda kayıt oluşmaz.
    version: 9,
    up: async (tx) => {
      await tx.exec(`
        INSERT OR IGNORE INTO app_settings (key, value)
        SELECT marks.key, '1' FROM (
          SELECT 'onboarding_done' AS key
          UNION ALL SELECT 'hint_seen_sorted'
          UNION ALL SELECT 'hint_seen_inbox'
          UNION ALL SELECT 'hint_seen_task'
        ) AS marks
        WHERE EXISTS (SELECT 1 FROM notes)
          OR EXISTS (SELECT 1 FROM note_inputs)
          OR EXISTS (SELECT 1 FROM categories WHERE is_inbox = 0);
      `);
    },
  },
  {
    // «Gelen Kutusu» artık «Kategorisiz» görünür (ADR-032). Ad anahtarı UNIQUE'tir: kullanıcının
    // aynı adlı kategorisi varsa silinmez, «Kategorisiz 2» gibi boş bir ada geçer; notları kalır.
    version: 10,
    up: async (tx) => {
      const clash = await tx.getFirst<{ id: string }>(
        'SELECT id FROM categories WHERE name_key = ? AND is_inbox = 0',
        [INBOX_NAME_KEY],
      );
      if (clash !== null) {
        let n = 2;
        while (
          (await tx.getFirst('SELECT 1 AS n FROM categories WHERE name_key = ?', [
            `${INBOX_NAME_KEY} ${n}`,
          ])) !== null
        ) {
          n += 1;
        }
        await tx.run('UPDATE categories SET name = ?, name_key = ? WHERE id = ?', [
          `${INBOX_CATEGORY_NAME} ${n}`,
          `${INBOX_NAME_KEY} ${n}`,
          clash.id,
        ]);
      }
      await tx.run('UPDATE categories SET name = ?, name_key = ? WHERE id = ?', [
        INBOX_CATEGORY_NAME,
        INBOX_NAME_KEY,
        INBOX_CATEGORY_ID,
      ]);
    },
  },
  {
    // Not öne çıkarma (BL-28) ve çöp kutusu (BL-29) (ADR-033). `pinned_at` eşitlenir;
    // `trashed_notes` yalnız bu telefondadır ve tetikleyicisi yoktur.
    version: 11,
    up: async (tx) => {
      await tx.exec(`
        ALTER TABLE notes ADD COLUMN pinned_at TEXT;
        CREATE TABLE trashed_notes (
          id TEXT PRIMARY KEY NOT NULL,
          trashed_at TEXT NOT NULL,
          text TEXT NOT NULL,
          category_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          kind TEXT NOT NULL,
          due_date TEXT,
          completed_at TEXT,
          suggested_category TEXT,
          category_corrected_at TEXT,
          remind_at TEXT,
          pinned_at TEXT
        );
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
