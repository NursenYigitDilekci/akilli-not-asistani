/// <reference types="node" />
/**
 * @jest-environment node
 */
import { type HintId, HINTS, hintSeenKey, ONBOARDING_DONE_KEY } from '../../domain/onboarding';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AppDatabase } from '../database';
import {
  getSchemaVersion,
  INBOX_CATEGORY_ID,
  LATEST_SCHEMA_VERSION,
  migrate,
} from '../schema';
import { openNodeDatabase } from '../testing/nodeDatabase';

const NOW = '2026-12-16T10:00:00.000Z';

type CategoryRow = { id: string; name: string; name_key: string; is_inbox: number };

async function insertCategory(db: AppDatabase, id: string, name: string, key: string) {
  await db.run(
    'INSERT INTO categories (id, name, name_key, is_inbox, created_at) VALUES (?, ?, ?, 0, ?)',
    [id, name, key, NOW],
  );
}

describe('migrate', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db, () => NOW);
  });

  afterEach(async () => {
    await db.close();
  });

  it('boş veritabanında son şema sürümüne çıkar ve tek Gelen Kutusu oluşturur', async () => {
    expect(await getSchemaVersion(db)).toBe(LATEST_SCHEMA_VERSION);
    const categories = await db.getAll<CategoryRow>('SELECT id, name, name_key, is_inbox FROM categories');
    expect(categories).toEqual([
      { id: INBOX_CATEGORY_ID, name: 'Kategorisiz', name_key: 'kategorisiz', is_inbox: 1 },
    ]);
  });

  it('ikinci kez çalıştırılınca hiçbir şeyi tekrarlamaz', async () => {
    await migrate(db, () => NOW);
    const row = await db.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
    expect(row?.n).toBe(1);
  });

  it('aynı ad anahtarıyla ikinci kategoriyi reddeder', async () => {
    await insertCategory(db, 'c1', 'Market', 'market');
    await expect(insertCategory(db, 'c2', 'market', 'market')).rejects.toThrow(/UNIQUE/);
  });

  it('Gelen Kutusu adını kullanıcı kategorisine vermez', async () => {
    await expect(insertCategory(db, 'c1', 'kategorisiz', 'kategorisiz')).rejects.toThrow(/UNIQUE/);
  });

  it('ikinci bir Gelen Kutusu oluşturulamaz', async () => {
    await expect(
      db.run(
        'INSERT INTO categories (id, name, name_key, is_inbox, created_at) VALUES (?, ?, ?, 1, ?)',
        ['x', 'Diğer', 'diğer', NOW],
      ),
    ).rejects.toThrow(/UNIQUE/);
  });

  it('boş metinli not veya giriş kaydetmez', async () => {
    await expect(
      db.run(
        'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        ['n1', '   ', INBOX_CATEGORY_ID, NOW, NOW],
      ),
    ).rejects.toThrow(/CHECK/);
    await expect(
      db.run(
        'INSERT INTO note_inputs (id, raw_text, status, created_at) VALUES (?, ?, ?, ?)',
        ['i1', '', 'pending', NOW],
      ),
    ).rejects.toThrow(/CHECK/);
  });

  it('var olmayan kategoriye not bağlanamaz ve notu olan kategori doğrudan silinemez', async () => {
    await expect(
      db.run(
        'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        ['n1', 'Süt al', 'yok', NOW, NOW],
      ),
    ).rejects.toThrow(/FOREIGN KEY/);

    await insertCategory(db, 'c1', 'Market', 'market');
    await db.run(
      'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      ['n1', 'Süt al', 'c1', NOW, NOW],
    );
    await expect(db.run('DELETE FROM categories WHERE id = ?', ['c1'])).rejects.toThrow(/FOREIGN KEY/);
  });

  it('transaction hata verirse hiçbir değişiklik kalmaz', async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.run(
          'INSERT INTO categories (id, name, name_key, is_inbox, created_at) VALUES (?, ?, ?, 0, ?)',
          ['c1', 'Market', 'market', NOW],
        );
        throw new Error('yarıda kesildi');
      }),
    ).rejects.toThrow('yarıda kesildi');

    const row = await db.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
    expect(row?.n).toBe(1);
  });
});

describe('migrate — dosya veritabanı', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'akilli-not-test-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('veriler kapatıp yeniden açınca korunur', async () => {
    const path = join(dir, 'test.db');
    const first = openNodeDatabase(path);
    await migrate(first, () => NOW);
    await insertCategory(first, 'c1', 'Market', 'market');
    await first.close();

    const second = openNodeDatabase(path);
    await migrate(second, () => NOW);
    const names = await second.getAll<{ name: string }>('SELECT name FROM categories ORDER BY name');
    expect(names.map((r) => r.name)).toEqual(['Kategorisiz', 'Market']);
    await second.close();
  });

  it('uygulamadan yeni bir şema sürümüyle karşılaşınca açmayı reddeder', async () => {
    const db = openNodeDatabase(join(dir, 'future.db'));
    await db.exec(`PRAGMA user_version = ${LATEST_SCHEMA_VERSION + 1}`);
    await expect(migrate(db, () => NOW)).rejects.toThrow(/yeni/);
    await db.close();
  });
});

describe('migration 2 — işlenmiş giriş durumu', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = openNodeDatabase();
  });

  afterEach(async () => {
    await db.close();
  });

  it('sürüm 1\'deki bekleyen girişleri kaybetmeden yükseltir', async () => {
    await migrate(db, () => NOW, 1);
    await db.run(
      `INSERT INTO note_inputs (id, raw_text, status, created_at) VALUES ('i1', 'Süt al', 'pending', ?)`,
      [NOW],
    );
    await migrate(db, () => NOW);
    expect(await getSchemaVersion(db)).toBe(LATEST_SCHEMA_VERSION);
    expect(
      await db.getAll(
        'SELECT id, raw_text, status, created_at, processed_at, attempt_count FROM note_inputs',
      ),
    ).toEqual([
      {
        id: 'i1',
        raw_text: 'Süt al',
        status: 'pending',
        created_at: NOW,
        processed_at: null,
        attempt_count: 0,
      },
    ]);
  });

  it('bilinmeyen durumu ve durumla uyumsuz işlem zamanını reddeder', async () => {
    await migrate(db, () => NOW);
    const insert = (status: string, processedAt: string | null) =>
      db.run(
        `INSERT INTO note_inputs (id, raw_text, status, created_at, processed_at) VALUES (?, 'x', ?, ?, ?)`,
        [`${status}-${processedAt}`, status, NOW, processedAt],
      );
    await expect(insert('bilinmeyen', null)).rejects.toThrow(/CHECK/);
    await expect(insert('pending', NOW)).rejects.toThrow(/CHECK/);
    await expect(insert('processed', null)).rejects.toThrow(/CHECK/);
    await expect(insert('processed', NOW)).resolves.toEqual({ changes: 1 });
  });
});

describe('migration 4 — not türü, tarih, tamamlanma ve ayarlar (ADR-018)', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = openNodeDatabase();
  });

  afterEach(async () => {
    await db.close();
  });

  it('sürüm 3 verisini korur; eski notlar «not» olur, tarih ve tamamlanma boştur', async () => {
    await migrate(db, () => NOW, 3);
    await db.run(
      'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      ['n1', 'Süt al', INBOX_CATEGORY_ID, NOW, NOW],
    );
    await migrate(db, () => NOW, 4);
    expect(await getSchemaVersion(db)).toBe(4);
    const row = await db.getFirst<{ text: string; kind: string; due_date: null; completed_at: null }>(
      'SELECT text, kind, due_date, completed_at FROM notes WHERE id = ?',
      ['n1'],
    );
    expect(row).toEqual({ text: 'Süt al', kind: 'note', due_date: null, completed_at: null });
  });

  it('geçersiz tür ve tarih biçimini reddeder', async () => {
    await migrate(db, () => NOW);
    const insert = (kind: string, due: string | null) =>
      db.run(
        'INSERT INTO notes (id, text, category_id, created_at, updated_at, kind, due_date) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [`n-${kind}-${due}`, 'Deneme', INBOX_CATEGORY_ID, NOW, NOW, kind, due],
      );
    await expect(insert('event', null)).rejects.toThrow(/CHECK/);
    await expect(insert('task', '25.12.2026')).rejects.toThrow(/CHECK/);
    await expect(insert('task', '2026-12-25')).resolves.toBeDefined();
  });

  it('ayar tablosu anahtar başına tek değer tutar', async () => {
    await migrate(db, () => NOW);
    await db.run('INSERT INTO app_settings (key, value) VALUES (?, ?)', ['a', '1']);
    await expect(
      db.run('INSERT INTO app_settings (key, value) VALUES (?, ?)', ['a', '2']),
    ).rejects.toThrow(/UNIQUE|PRIMARY/);
  });
});

describe('migration 5 — kategori önerisi ve düzeltmeler (BL-07, BL-08)', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = openNodeDatabase();
  });

  afterEach(async () => {
    await db.close();
  });

  it('sürüm 4 verisini korur; yeni alanlar boş başlar', async () => {
    await migrate(db, () => NOW, 4);
    await db.run(
      'INSERT INTO notes (id, text, category_id, created_at, updated_at, kind) VALUES (?, ?, ?, ?, ?, ?)',
      ['n1', 'Süt al', INBOX_CATEGORY_ID, NOW, NOW, 'task'],
    );
    await migrate(db, () => NOW);
    expect(await getSchemaVersion(db)).toBe(LATEST_SCHEMA_VERSION);
    expect(
      await db.getFirst(
        'SELECT text, kind, suggested_category, category_corrected_at FROM notes WHERE id = ?',
        ['n1'],
      ),
    ).toEqual({ text: 'Süt al', kind: 'task', suggested_category: null, category_corrected_at: null });
  });

  it('boş öneri adını reddeder', async () => {
    await migrate(db, () => NOW);
    await expect(
      db.run(
        'INSERT INTO notes (id, text, category_id, created_at, updated_at, suggested_category) VALUES (?, ?, ?, ?, ?, ?)',
        ['n1', 'Deneme', INBOX_CATEGORY_ID, NOW, NOW, '  '],
      ),
    ).rejects.toThrow(/CHECK/);
  });
});

describe('migration 7 — saklı kategori rengi (ADR-027)', () => {
  it('mevcut kategorilere farklı renk verir; eşitleme durumuna dokunmaz', async () => {
    const db = openNodeDatabase();
    await migrate(db, () => NOW, 6);
    for (const id of ['a', 'b', 'c']) {
      await insertCategory(db, id, id, id);
    }
    await db.run('DELETE FROM sync_outbox');
    const before = await db.getAll('SELECT id, modified_at FROM categories ORDER BY id');

    await migrate(db, () => NOW);

    expect(
      await db.getAll('SELECT id, color_index FROM categories WHERE is_inbox = 0 ORDER BY id'),
    ).toEqual([
      { id: 'a', color_index: 0 },
      { id: 'b', color_index: 1 },
      { id: 'c', color_index: 2 },
    ]);
    expect(await db.getAll('SELECT id, modified_at FROM categories ORDER BY id')).toEqual(before);
    expect(await db.getAll('SELECT * FROM sync_outbox')).toEqual([]);
    expect(await db.getAll("SELECT * FROM sync_state WHERE key = 'applying'")).toEqual([]);
    await db.close();
  });
});

describe('migration 8 — görev hatırlatması (BL-21)', () => {
  it('sürüm 7 verisini ve eşitleme durumunu korur; bozuk biçimi reddeder', async () => {
    const db = openNodeDatabase();
    await migrate(db, () => NOW, 7);
    await db.run(
      "INSERT INTO notes (id, text, category_id, created_at, updated_at, kind) VALUES ('n1', 'Süt al', ?, ?, ?, 'task')",
      [INBOX_CATEGORY_ID, NOW, NOW],
    );
    await db.run('DELETE FROM sync_outbox');
    await migrate(db, () => NOW);
    expect(await db.getFirst('SELECT text, kind, remind_at FROM notes')).toEqual({
      text: 'Süt al',
      kind: 'task',
      remind_at: null,
    });
    expect(await db.getAll('SELECT * FROM sync_outbox')).toEqual([]);
    await db.run("UPDATE notes SET remind_at = '2026-12-22T09:00'");
    await expect(db.run("UPDATE notes SET remind_at = 'yarın'")).rejects.toThrow(/CHECK/);
    await db.close();
  });
});

describe('migration 9 — ilk kullanım göstergeleri (ADR-030)', () => {
  let db: AppDatabase;
  const marks = () =>
    db.getAll<{ key: string }>(
      "SELECT key FROM app_settings WHERE key = 'onboarding_done' OR key LIKE 'hint_seen_%' ORDER BY key",
    );

  beforeEach(() => {
    db = openNodeDatabase();
  });

  afterEach(async () => {
    await db.close();
  });

  it('verisi olan mevcut kullanıcıda hepsi görülmüş sayılır', async () => {
    await migrate(db, () => NOW, 8);
    await db.run(
      'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      ['n1', 'Süt al', INBOX_CATEGORY_ID, NOW, NOW],
    );
    await migrate(db, () => NOW);
    expect((await marks()).map((row) => row.key)).toEqual(
      [ONBOARDING_DONE_KEY, ...Object.keys(HINTS).map((id) => hintSeenKey(id as HintId))].sort(),
    );
  });

  it('yeni kurulumda kayıt oluşmaz', async () => {
    await migrate(db, () => NOW);
    expect(await marks()).toEqual([]);
  });
});

describe('migration 10 — «Kategorisiz» adı (ADR-032)', () => {
  it('bölümün adını değiştirir; aynı adlı kullanıcı kategorisi ve notu kaybolmaz', async () => {
    const db = openNodeDatabase();
    await migrate(db, () => NOW, 9);
    await insertCategory(db, 'c1', 'Kategorisiz', 'kategorisiz');
    await insertCategory(db, 'c2', 'Kategorisiz 2', 'kategorisiz 2');
    for (const [id, category] of [['n1', 'c1'], ['n2', INBOX_CATEGORY_ID]]) {
      await db.run(
        'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        [id, 'Süt al', category, NOW, NOW],
      );
    }
    await migrate(db, () => NOW);
    expect(await db.getAll('SELECT id, name, name_key FROM categories ORDER BY id')).toEqual([
      { id: 'c1', name: 'Kategorisiz 3', name_key: 'kategorisiz 3' },
      { id: 'c2', name: 'Kategorisiz 2', name_key: 'kategorisiz 2' },
      { id: INBOX_CATEGORY_ID, name: 'Kategorisiz', name_key: 'kategorisiz' },
    ]);
    expect(await db.getAll('SELECT id, category_id FROM notes ORDER BY id')).toEqual([
      { id: 'n1', category_id: 'c1' },
      { id: 'n2', category_id: INBOX_CATEGORY_ID },
    ]);
    await db.close();
  });
});
