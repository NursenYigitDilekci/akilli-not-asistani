/// <reference types="node" />
/**
 * @jest-environment node
 */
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
      { id: INBOX_CATEGORY_ID, name: 'Gelen Kutusu', name_key: 'gelen kutusu', is_inbox: 1 },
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
    await expect(insertCategory(db, 'c1', 'gelen kutusu', 'gelen kutusu')).rejects.toThrow(/UNIQUE/);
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
    expect(names.map((r) => r.name)).toEqual(['Gelen Kutusu', 'Market']);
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
