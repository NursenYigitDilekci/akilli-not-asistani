/// <reference types="node" />
/**
 * @jest-environment node
 */
import {
  createCategory,
  deleteCategory,
  listCategories,
  renameCategory,
} from '../categoryRepository';
import type { AppDatabase } from '../database';
import { INBOX_CATEGORY_ID, migrate } from '../schema';
import { openNodeDatabase } from '../testing/nodeDatabase';

// Sentetik örnek veriler; gerçek kullanıcı notu değildir.
const NOW = '2026-12-16T10:00:00.000Z';

async function addNote(db: AppDatabase, id: string, text: string, categoryId: string) {
  await db.run(
    'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [id, text, categoryId, NOW, NOW],
  );
}

async function noteCategory(db: AppDatabase, id: string): Promise<string | undefined> {
  const row = await db.getFirst<{ category_id: string }>(
    'SELECT category_id FROM notes WHERE id = ?',
    [id],
  );
  return row?.category_id;
}

describe('categoryRepository', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db, () => NOW);
  });

  afterEach(async () => {
    await db.close();
  });

  describe('createCategory (AC-10, AC-12)', () => {
    it('adı kırparak oluşturur; Gelen Kutusu listede önce gelir', async () => {
      const result = await createCategory(db, { id: 'm', name: '  Market ', createdAt: NOW });
      expect(result).toEqual({ ok: true, value: { id: 'm', name: 'Market' } });
      expect(await listCategories(db)).toEqual([
        { id: INBOX_CATEGORY_ID, name: 'Gelen Kutusu', isInbox: true, noteCount: 0, colorIndex: 0 },
        { id: 'm', name: 'Market', isInbox: false, noteCount: 0, colorIndex: 0 },
      ]);
    });

    it('her yeni kategoriye farklı renk verir; silinenin rengi yeniden kullanılır (ADR-027)', async () => {
      for (const id of ['a', 'b', 'c']) {
        await createCategory(db, { id, name: id, createdAt: NOW });
      }
      const colors = async () =>
        (await listCategories(db)).filter((c) => !c.isInbox).map((c) => [c.id, c.colorIndex]);
      expect(await colors()).toEqual([['a', 0], ['b', 1], ['c', 2]]);
      await deleteCategory(db, 'b');
      await createCategory(db, { id: 'd', name: 'd', createdAt: NOW });
      expect(await colors()).toEqual([['a', 0], ['c', 2], ['d', 1]]);
    });

    it('boş ve yalnız boşluk içeren adı reddeder', async () => {
      expect(await createCategory(db, { id: 'x', name: '', createdAt: NOW })).toEqual({
        ok: false,
        error: 'empty',
      });
      expect(await createCategory(db, { id: 'x', name: '   ', createdAt: NOW })).toEqual({
        ok: false,
        error: 'empty',
      });
    });

    it.each(['market', ' Market ', 'MARKET'])('«%s» mükerrer sayılır', async (name) => {
      await createCategory(db, { id: 'm', name: 'Market', createdAt: NOW });
      expect(await createCategory(db, { id: 'x', name, createdAt: NOW })).toEqual({
        ok: false,
        error: 'duplicate',
      });
    });

    it('Türkçe «İş» ile «iş» mükerrer sayılır', async () => {
      await createCategory(db, { id: 'i', name: 'İş', createdAt: NOW });
      expect(await createCategory(db, { id: 'x', name: 'iş', createdAt: NOW })).toEqual({
        ok: false,
        error: 'duplicate',
      });
    });

    it('«Gelen Kutusu» adıyla kategori oluşturulamaz', async () => {
      expect(await createCategory(db, { id: 'x', name: 'gelen kutusu', createdAt: NOW })).toEqual({
        ok: false,
        error: 'duplicate',
      });
    });
  });

  describe('renameCategory (AC-10, AC-12, AC-13)', () => {
    beforeEach(async () => {
      await createCategory(db, { id: 'm', name: 'Market', createdAt: NOW });
      await createCategory(db, { id: 'e', name: 'Ev', createdAt: NOW });
      await addNote(db, 'n1', 'Süt al', 'm');
    });

    it('yeniden adlandırır; bağlı notlar kaybolmaz', async () => {
      expect(await renameCategory(db, 'm', ' Alışveriş ')).toEqual({
        ok: true,
        value: { name: 'Alışveriş' },
      });
      const market = (await listCategories(db)).find((c) => c.id === 'm');
      expect(market).toMatchObject({ name: 'Alışveriş', noteCount: 1 });
      expect(await noteCategory(db, 'n1')).toBe('m');
    });

    it('aynı kategorinin yalnız harf büyüklüğünü değiştirmeye izin verir', async () => {
      expect(await renameCategory(db, 'm', 'MARKET')).toEqual({ ok: true, value: { name: 'MARKET' } });
    });

    it('başka kategorinin adını ve boş adı reddeder', async () => {
      expect(await renameCategory(db, 'm', 'ev')).toEqual({ ok: false, error: 'duplicate' });
      expect(await renameCategory(db, 'm', '  ')).toEqual({ ok: false, error: 'empty' });
      expect((await listCategories(db)).find((c) => c.id === 'm')?.name).toBe('Market');
    });

    it('Gelen Kutusu yeniden adlandırılamaz', async () => {
      expect(await renameCategory(db, INBOX_CATEGORY_ID, 'Diğer')).toEqual({
        ok: false,
        error: 'inbox',
      });
    });

    it('olmayan kategori için not_found döner', async () => {
      expect(await renameCategory(db, 'yok', 'Yeni')).toEqual({ ok: false, error: 'not_found' });
    });
  });

  describe('deleteCategory (AC-11, AC-13)', () => {
    beforeEach(async () => {
      await createCategory(db, { id: 'm', name: 'Market', createdAt: NOW });
      await createCategory(db, { id: 'e', name: 'Ev', createdAt: NOW });
      await addNote(db, 'n1', 'Süt al', 'm');
      await addNote(db, 'n2', 'Ekmek al', 'm');
      await addNote(db, 'n3', 'Çamaşırları kurut', 'e');
    });

    it("kategoriyi siler, notlarını Gelen Kutusu'na taşır, diğerlerine dokunmaz", async () => {
      expect(await deleteCategory(db, 'm')).toEqual({ ok: true, value: { movedNotes: 2 } });
      const categories = await listCategories(db);
      expect(categories.map((c) => c.id)).toEqual([INBOX_CATEGORY_ID, 'e']);
      expect(categories[0].noteCount).toBe(2);
      expect(await noteCategory(db, 'n1')).toBe(INBOX_CATEGORY_ID);
      expect(await noteCategory(db, 'n3')).toBe('e');
    });

    it('silinen kategorinin adı yeniden kullanılabilir', async () => {
      await deleteCategory(db, 'm');
      expect((await createCategory(db, { id: 'm2', name: 'market', createdAt: NOW })).ok).toBe(true);
    });

    it('Gelen Kutusu silinemez', async () => {
      expect(await deleteCategory(db, INBOX_CATEGORY_ID)).toEqual({ ok: false, error: 'inbox' });
      expect(await listCategories(db)).toHaveLength(3);
    });

    it('olmayan kategori için not_found döner', async () => {
      expect(await deleteCategory(db, 'yok')).toEqual({ ok: false, error: 'not_found' });
    });
  });
});
