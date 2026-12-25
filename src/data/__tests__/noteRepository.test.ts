/// <reference types="node" />
/**
 * @jest-environment node
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createCategory, deleteCategory, getCategory } from '../categoryRepository';
import type { AppDatabase } from '../database';
import {
  deleteNote,
  deleteNotesByIds,
  deleteNotesInCategory,
  getNote,
  listNotesByCategory,
  listRecentNotes,
  getResurfacedNote,
  listPinnedNotes,
  setNotePinned,
  listOpenTasks,
  moveNote,
  searchNotes,
  setNoteDueDate,
  setNoteKind,
  setTaskCompleted,
  updateNoteText,
} from '../noteRepository';
import { INBOX_CATEGORY_ID, migrate } from '../schema';
import { setSetting } from '../settingsRepository';
import { restoreNotes } from '../trashRepository';
import { openNodeDatabase } from '../testing/nodeDatabase';

// Sentetik örnek veriler; gerçek kullanıcı notu değildir.
const T0 = '2026-12-16T10:00:00.000Z';
const T9 = '2026-12-16T11:00:00.000Z';

/** P1'de not oluşturan uygulama akışı yok (D-01); testler notu doğrudan ekler. */
async function addNote(db: AppDatabase, id: string, text: string, categoryId: string, at = T0) {
  await db.run(
    'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [id, text, categoryId, at, at],
  );
}

async function seed(db: AppDatabase) {
  await migrate(db, () => T0);
  await createCategory(db, { id: 'm', name: 'Market', createdAt: T0 });
  await createCategory(db, { id: 'e', name: 'Ev', createdAt: T0 });
  await addNote(db, 'n1', 'Süt al', 'm');
  await addNote(db, 'n2', 'Çamaşırları kurut', 'e');
}

describe('noteRepository', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await seed(db);
  });

  afterEach(async () => {
    await db.close();
  });

  it('notu kategori adıyla birlikte okur', async () => {
    expect(await getNote(db, 'n1')).toEqual({
      id: 'n1',
      text: 'Süt al',
      categoryId: 'm',
      categoryName: 'Market',
      categoryColorIndex: 0,
      createdAt: T0,
      updatedAt: T0,
      kind: 'note',
      dueDate: null,
      completedAt: null,
      suggestedCategory: null,
      remindAt: null,
      pinnedAt: null,
    });
    expect(await getNote(db, 'yok')).toBeNull();
  });

  it('son notları en yeni önce ve en fazla 10 tane listeler (D-11)', async () => {
    for (let i = 0; i < 12; i++) {
      await addNote(db, `r${i}`, `Not ${i}`, 'm', `2026-12-16T12:${String(i).padStart(2, '0')}:00.000Z`);
    }
    const recent = await listRecentNotes(db);
    expect(recent).toHaveLength(10);
    expect(recent[0].id).toBe('r11');
    expect(recent[9].id).toBe('r2');
  });

  it('kategoriye göre listeler', async () => {
    expect((await listNotesByCategory(db, 'm')).map((n) => n.id)).toEqual(['n1']);
    expect(await listNotesByCategory(db, INBOX_CATEGORY_ID)).toEqual([]);
  });

  describe('görevler (BL-03, BL-04, BL-05)', () => {
    it('notu göreve çevirir, tarih koyar; açık görevler tarihe göre sıralanır', async () => {
      await addNote(db, 'n3', 'Rapor yaz', 'm', T9);
      expect(await setNoteKind(db, 'n1', 'task', T9)).toEqual({ ok: true });
      expect(await setNoteKind(db, 'n2', 'task', T9)).toEqual({ ok: true });
      expect(await setNoteKind(db, 'n3', 'task', T9)).toEqual({ ok: true });
      await setNoteDueDate(db, 'n1', '2026-12-25', T9);
      await setNoteDueDate(db, 'n2', '2026-12-21', T9);
      expect((await listOpenTasks(db)).map((n) => n.id)).toEqual(['n2', 'n1', 'n3']);
      expect((await getNote(db, 'n2'))?.dueDate).toBe('2026-12-21');
    });

    it('açık görev «Son notlar»da tekrar edilmez; tamamlanınca orada görünür', async () => {
      await setNoteKind(db, 'n1', 'task', T9);
      expect((await listRecentNotes(db)).map((n) => n.id)).toEqual(['n2']);
      expect(await setTaskCompleted(db, 'n1', true, T9)).toEqual({ ok: true });
      expect(await listOpenTasks(db)).toEqual([]);
      expect((await listRecentNotes(db)).map((n) => n.id)).toContain('n1');
    });

    it('tamamlama tekrarında ilk zaman kalır; yeniden açılabilir', async () => {
      await setNoteKind(db, 'n1', 'task', T0);
      await setTaskCompleted(db, 'n1', true, T0);
      await setTaskCompleted(db, 'n1', true, T9);
      expect((await getNote(db, 'n1'))?.completedAt).toBe(T0);
      await setTaskCompleted(db, 'n1', false, T9);
      expect((await getNote(db, 'n1'))?.completedAt).toBeNull();
    });

    it('not tamamlanamaz; nota dönen görevin tamamlanma bilgisi silinir', async () => {
      expect(await setTaskCompleted(db, 'n1', true, T9)).toEqual({ ok: false, error: 'not_task' });
      await setNoteKind(db, 'n1', 'task', T9);
      await setTaskCompleted(db, 'n1', true, T9);
      await setNoteKind(db, 'n1', 'note', T9);
      expect(await getNote(db, 'n1')).toMatchObject({ kind: 'note', completedAt: null });
    });

    it('geçersiz tarihi reddeder, tarihi kaldırabilir; olmayan not not_found', async () => {
      expect(await setNoteDueDate(db, 'n1', '2026-02-30', T9)).toEqual({
        ok: false,
        error: 'invalid_date',
      });
      await setNoteDueDate(db, 'n1', '2026-12-25', T9);
      await setNoteDueDate(db, 'n1', null, T9);
      expect((await getNote(db, 'n1'))?.dueDate).toBeNull();
      expect(await setNoteKind(db, 'yok', 'task', T9)).toEqual({ ok: false, error: 'not_found' });
      expect(await setTaskCompleted(db, 'yok', true, T9)).toEqual({ ok: false, error: 'not_found' });
    });
  });

  describe('getResurfacedNote (BL-18)', () => {
    // Yerel saatle «bugün»: 20.12.2026 öğlen. Seed notları 16.12'de (4 gün) — aday değil.
    const NOW = new Date(2026, 11, 20, 12, 0);
    const OLD = new Date(2026, 11, 10, 9, 0).toISOString();

    it('7 günden yeni not yoksa bir şey göstermez', async () => {
      expect(await getResurfacedNote(db, NOW)).toBeNull();
    });

    it('eski notu gösterir; gün içinde aynı kalır', async () => {
      await addNote(db, 'o1', 'Eski fikir', 'm', OLD);
      await addNote(db, 'o2', 'Başka eski fikir', 'e', OLD);
      const first = await getResurfacedNote(db, NOW);
      expect(['o1', 'o2']).toContain(first?.note.id);
      expect(first?.ageDays).toBe(10);
      const later = await getResurfacedNote(db, new Date(2026, 11, 20, 22, 0));
      expect(later?.note.id).toBe(first?.note.id);
    });

    it('tamamlanmış görevi göstermez', async () => {
      await addNote(db, 'o1', 'Bitmiş iş', 'm', OLD);
      await db.run("UPDATE notes SET kind = 'task', completed_at = ? WHERE id = 'o1'", [T9]);
      expect(await getResurfacedNote(db, NOW)).toBeNull();
    });

    it('bugün gizlenince yarına kadar, kapatılınca hiç göstermez', async () => {
      await addNote(db, 'o1', 'Eski fikir', 'm', OLD);
      await setSetting(db, 'resurface_hidden_on', '2026-12-20');
      expect(await getResurfacedNote(db, NOW)).toBeNull();
      expect((await getResurfacedNote(db, new Date(2026, 11, 21, 8, 0)))?.note.id).toBe('o1');
      await setSetting(db, 'resurface_enabled', '0');
      expect(await getResurfacedNote(db, new Date(2026, 11, 21, 8, 0))).toBeNull();
    });
  });

  describe('searchNotes (BL-19)', () => {
    it('tüm kategorilerde Türkçe harf kuralıyla arar, en yeni önce', async () => {
      await addNote(db, 'n3', 'Sütçüye uğra', 'e', T9);
      expect((await searchNotes(db, 'SÜT')).map((n) => n.id)).toEqual(['n3', 'n1']);
      expect((await searchNotes(db, 'çamaşır')).map((n) => n.id)).toEqual(['n2']);
    });

    it('boş sorgu ve eşleşmeyen sorgu boş döner', async () => {
      expect(await searchNotes(db, '  ')).toEqual([]);
      expect(await searchNotes(db, 'yumurta')).toEqual([]);
    });

    it('sonuç sayısını sınırlar', async () => {
      for (let i = 0; i < 5; i++) {
        await addNote(db, `s${i}`, `Süt ${i}`, 'm', T9);
      }
      expect(await searchNotes(db, 'süt', 3)).toHaveLength(3);
    });
  });

  describe('updateNoteText (AC-07)', () => {
    it('metni kırparak günceller ve updated_at değişir', async () => {
      expect(await updateNoteText(db, 'n1', '  Süt ve ekmek al ', T9)).toEqual({ ok: true });
      expect(await getNote(db, 'n1')).toMatchObject({ text: 'Süt ve ekmek al', updatedAt: T9 });
    });

    it('boş metni reddeder, mevcut metin korunur', async () => {
      expect(await updateNoteText(db, 'n1', '   ', T9)).toEqual({ ok: false, error: 'empty' });
      expect((await getNote(db, 'n1'))?.text).toBe('Süt al');
    });

    it('silinmiş notu yeniden oluşturmaz (AC-21)', async () => {
      await deleteNote(db, 'n1');
      expect(await updateNoteText(db, 'n1', 'Geri gel', T9)).toEqual({ ok: false, error: 'not_found' });
      expect(await getNote(db, 'n1')).toBeNull();
    });
  });

  describe('moveNote (AC-09)', () => {
    it('notu yalnız hedef kategoride gösterir', async () => {
      expect(await moveNote(db, 'n1', 'e', T9)).toEqual({ ok: true });
      expect((await listNotesByCategory(db, 'm')).map((n) => n.id)).toEqual([]);
      expect((await listNotesByCategory(db, 'e')).map((n) => n.id).sort()).toEqual(['n1', 'n2']);
      expect((await getCategory(db, 'e'))?.noteCount).toBe(2);
    });

    it("Gelen Kutusu'na taşınabilir", async () => {
      expect(await moveNote(db, 'n1', INBOX_CATEGORY_ID, T9)).toEqual({ ok: true });
      expect((await getNote(db, 'n1'))?.categoryName).toBe('Kategorisiz');
    });

    it('silinmiş kategoriye taşımaz; not yerinde kalır', async () => {
      await deleteCategory(db, 'e');
      expect(await moveNote(db, 'n1', 'e', T9)).toEqual({ ok: false, error: 'category_not_found' });
      expect((await getNote(db, 'n1'))?.categoryId).toBe('m');
    });

    it('olmayan not için not_found döner', async () => {
      expect(await moveNote(db, 'yok', 'e', T9)).toEqual({ ok: false, error: 'not_found' });
    });
  });

  describe('deleteNote (AC-08)', () => {
    it('notu siler; ikinci silme false döner', async () => {
      expect(await deleteNote(db, 'n1')).toBe(true);
      expect(await deleteNote(db, 'n1')).toBe(false);
      expect((await listRecentNotes(db)).map((n) => n.id)).toEqual(['n2']);
    });
  });

  describe('deleteNotesInCategory (AC-29, Gelen Kutusu «Tümünü sil»)', () => {
    beforeEach(async () => {
      await addNote(db, 'g1', 'Kitabı geri ver', INBOX_CATEGORY_ID, T0);
      await addNote(db, 'g2', 'Bir şey düşün', INBOX_CATEGORY_ID, T0);
    });

    it('yalnız verilen kimlikleri siler; sonradan gelen not ve diğer kategoriler kalır', async () => {
      // Onaydan sonra arka planda Gelen Kutusu'na yeni not düştü: kullanıcı onu görmedi.
      await addNote(db, 'g3', 'Yeni gelen', INBOX_CATEGORY_ID, T9);
      expect(await deleteNotesInCategory(db, INBOX_CATEGORY_ID, ['g1', 'g2'])).toHaveLength(2);
      expect((await listNotesByCategory(db, INBOX_CATEGORY_ID)).map((n) => n.id)).toEqual(['g3']);
      expect(await getNote(db, 'n1')).not.toBeNull();
    });

    it('bu arada başka kategoriye taşınan notu silmez; tekrar çağrı mükerrer etki yapmaz', async () => {
      await moveNote(db, 'g2', 'm', T9);
      expect(await deleteNotesInCategory(db, INBOX_CATEGORY_ID, ['g1', 'g2'])).toHaveLength(1);
      expect(await getNote(db, 'g2')).not.toBeNull();
      expect(await deleteNotesInCategory(db, INBOX_CATEGORY_ID, ['g1', 'g2'])).toHaveLength(0);
    });

    it('boş listede hiçbir şey yapmaz', async () => {
      expect(await deleteNotesInCategory(db, INBOX_CATEGORY_ID, [])).toHaveLength(0);
      expect(await listNotesByCategory(db, INBOX_CATEGORY_ID)).toHaveLength(2);
    });
  });

  describe('deleteNotesByIds (Son notlar «Tümünü sil»)', () => {
    it('yalnız verilen notları siler; sonradan eklenen not kalır; tekrar çağrı etkisiz', async () => {
      await addNote(db, 'g1', 'Kitabı geri ver', INBOX_CATEGORY_ID, T0);
      await addNote(db, 'g2', 'Yeni gelen', INBOX_CATEGORY_ID, T9);
      expect(await deleteNotesByIds(db, ['n1', 'g1'])).toHaveLength(2);
      expect(await getNote(db, 'n1')).toBeNull();
      expect(await getNote(db, 'g2')).not.toBeNull();
      expect(await deleteNotesByIds(db, ['n1', 'g1'])).toHaveLength(0);
      expect(await deleteNotesByIds(db, [])).toHaveLength(0);
    });
  });

  it('öne çıkanlar: son eklenen önce, tamamlanan görev yok, sıralama zamanı değişmez (BL-28)', async () => {
    await setNoteKind(db, 'n1', 'task', T9);
    const before = await getNote(db, 'n1');
    await setNotePinned(db, 'n1', true, T9);
    expect((await listPinnedNotes(db)).map((n) => n.id)).toEqual(['n1']);
    expect((await getNote(db, 'n1'))?.updatedAt).toBe(before?.updatedAt);
    await setTaskCompleted(db, 'n1', true, T9);
    expect(await listPinnedNotes(db)).toEqual([]);
    await setTaskCompleted(db, 'n1', false, T9);
    await setNotePinned(db, 'n1', false, T9);
    expect(await listPinnedNotes(db)).toEqual([]);
    expect(await setNotePinned(db, 'yok', true, T9)).toEqual({ ok: false, error: 'not_found' });
  });

  describe('restoreNotes («Geri al», ADR-031)', () => {
    it('notu tüm alanlarıyla yeni kimlikle geri getirir', async () => {
      await setNoteKind(db, 'n1', 'task', T9);
      await setNoteDueDate(db, 'n1', '2026-12-30', T9);
      const before = await getNote(db, 'n1');
      await setNotePinned(db, 'n1', true, T9);
      const pinned = { ...before, pinnedAt: T9 };
      await deleteNote(db, 'n1');
      expect(await restoreNotes(db, ['n1'], () => 'yeni')).toBe(1);
      // İkinci dokunuş mükerrer not oluşturmaz.
      expect(await restoreNotes(db, ['n1'], () => 'baska')).toBe(0);
      expect(await getNote(db, 'n1')).toBeNull();
      expect(await getNote(db, 'yeni')).toEqual({ ...pinned, id: 'yeni' });
    });

    it("kategori bu arada silindiyse not Gelen Kutusu'na döner", async () => {
      const deleted = await deleteNotesByIds(db, ['n1']);
      await db.run('UPDATE notes SET category_id = ? WHERE category_id = ?', [INBOX_CATEGORY_ID, 'm']);
      await db.run("DELETE FROM categories WHERE id = 'm'");
      await restoreNotes(db, deleted, () => 'yeni');
      expect((await getNote(db, 'yeni'))?.categoryId).toBe(INBOX_CATEGORY_ID);
    });
  });
});

describe('noteRepository — yeniden açılış (AC-07, AC-08, AC-09, AC-20)', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'akilli-not-test-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('düzenleme, taşıma ve silme kapatıp açınca korunur', async () => {
    const path = join(dir, 'test.db');
    const first = openNodeDatabase(path);
    await seed(first);
    await addNote(first, 'n3', 'Silinecek', 'm');
    await updateNoteText(first, 'n1', 'Süt ve ekmek al', T9);
    await moveNote(first, 'n2', 'm', T9);
    await deleteNote(first, 'n3');
    await first.close();

    const second = openNodeDatabase(path);
    await migrate(second, () => T0);
    const notes = await listNotesByCategory(second, 'm');
    expect(notes.map((n) => [n.id, n.text]).sort()).toEqual([
      ['n1', 'Süt ve ekmek al'],
      ['n2', 'Çamaşırları kurut'],
    ]);
    expect(await getNote(second, 'n3')).toBeNull();
    await second.close();
  });
});
