/// <reference types="node" />
/**
 * @jest-environment node
 */
import type { AppDatabase } from '../database';
import { buildExport, EXPORT_FORMAT, exportFileName, exportToCsv } from '../exportRepository';
import { INBOX_CATEGORY_ID, migrate } from '../schema';
import { openNodeDatabase } from '../testing/nodeDatabase';

const T = '2026-12-21T09:00:00.000Z';

describe('dışa aktarma', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db, () => T);
  });

  afterEach(async () => {
    await db.close();
  });

  it('kategorileri, notları ve işlenmemiş girişleri verir; işlenmiş girişleri vermez', async () => {
    // Sentetik veri; gerçek kullanıcı notu değildir.
    await db.run(
      "INSERT INTO categories (id, name, name_key, is_inbox, created_at) VALUES ('c1', 'Market', 'market', 0, ?)",
      [T],
    );
    await db.run(
      `INSERT INTO notes (id, text, category_id, created_at, updated_at, kind, due_date)
       VALUES ('n1', 'Süt al', 'c1', ?, ?, 'task', '2026-12-22')`,
      [T, T],
    );
    await db.run(
      "INSERT INTO note_inputs (id, raw_text, status, created_at) VALUES ('i1', 'Bekleyen metin', 'pending', ?)",
      [T],
    );
    await db.run(
      "INSERT INTO note_inputs (id, raw_text, status, created_at, processed_at) VALUES ('i2', 'Bitti', 'processed', ?, ?)",
      [T, T],
    );

    const data = await buildExport(db, T);
    expect(data.format).toBe(EXPORT_FORMAT);
    expect(data.categories.map((c) => [c.id, c.isInbox])).toEqual([
      [INBOX_CATEGORY_ID, true],
      ['c1', false],
    ]);
    expect(data.notes).toEqual([
      expect.objectContaining({
        id: 'n1',
        categoryName: 'Market',
        kind: 'task',
        dueDate: '2026-12-22',
      }),
    ]);
    expect(data.pendingInputs.map((i) => i.id)).toEqual(['i1']);
    expect(exportFileName(T, 'json')).toBe('akilli-not-2026-12-21.json');
    expect(exportFileName(T, 'csv')).toBe('akilli-not-2026-12-21.csv');

    const lines = exportToCsv(data).split('\r\n');
    expect(lines[0]).toMatch(/^\uFEFFMetin;Kategori;Tür;Durum;Tarih;/);
    expect(lines[1]).toMatch(/^Süt al;Market;Görev;Açık;2026-12-22;;;2026-12-21 \d\d:00;/);
    expect(lines[2]).toMatch(/^Bekleyen metin;;Ayrılmamış giriş;/);
    expect(lines).toHaveLength(4);
  });
});
