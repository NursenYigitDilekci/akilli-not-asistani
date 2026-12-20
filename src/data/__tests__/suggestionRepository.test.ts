/// <reference types="node" />
/**
 * @jest-environment node
 */
import { createCategory, listCategories } from '../categoryRepository';
import type { AppDatabase } from '../database';
import { applyProcessingResult } from '../processingRepository';
import { createPendingInput } from '../noteInputRepository';
import {
  CORRECTION_EXAMPLE_LIMIT,
  getNote,
  listCorrectionExamples,
  moveNote,
} from '../noteRepository';
import { INBOX_CATEGORY_ID, migrate } from '../schema';
import {
  acceptCategorySuggestion,
  dismissCategorySuggestion,
  listCategorySuggestions,
} from '../suggestionRepository';
import { openNodeDatabase } from '../testing/nodeDatabase';

// Sentetik örnek veriler; gerçek kullanıcı notu değildir.
const T0 = '2026-12-20T10:00:00.000Z';
const T1 = '2026-12-20T11:00:00.000Z';

async function addNote(
  db: AppDatabase,
  id: string,
  text: string,
  categoryId: string,
  suggested: string | null = null,
  at = T0,
) {
  await db.run(
    'INSERT INTO notes (id, text, category_id, created_at, updated_at, suggested_category) VALUES (?, ?, ?, ?, ?, ?)',
    [id, text, categoryId, at, at, suggested],
  );
}

describe('kategori önerileri (BL-07)', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db, () => T0);
    await createCategory(db, { id: 'm', name: 'Market', createdAt: T0 });
  });

  afterEach(async () => {
    await db.close();
  });

  it('işlem sonucu öneriyi yalnız Gelen Kutusu notunda saklar', async () => {
    await createPendingInput(db, { id: 'i1', rawText: 'x', createdAt: T0 });
    await applyProcessingResult(db, {
      inputId: 'i1',
      notes: [
        { text: 'Koşuya çık', categoryId: null, suggestedCategory: ' Spor ' },
        { text: 'Süt al', categoryId: 'm', suggestedCategory: 'Gıda' },
        { text: 'Ayakkabı al', categoryId: 'silinmis', suggestedCategory: 'Spor' },
      ],
      now: T0,
      newId: (() => {
        let i = 0;
        return () => `n${++i}`;
      })(),
    });
    expect((await getNote(db, 'n1'))?.suggestedCategory).toBe('Spor');
    expect((await getNote(db, 'n2'))?.suggestedCategory).toBeNull();
    // Kategori silinmiş (D-08): Gelen Kutusu'na gider ama öneri yoktur.
    expect((await getNote(db, 'n3'))?.suggestedCategory).toBeNull();
  });

  it('aynı adlı önerileri (D-06) gruplar; Gelen Kutusu adını ve başka kategorideki notu atlar', async () => {
    await addNote(db, 'a', 'Koşu', INBOX_CATEGORY_ID, 'Spor', T0);
    await addNote(db, 'b', 'Yüzme', INBOX_CATEGORY_ID, 'spor', T1);
    await addNote(db, 'c', 'Ekmek', INBOX_CATEGORY_ID, 'MARKET');
    await addNote(db, 'd', 'Belirsiz', INBOX_CATEGORY_ID, 'gelen kutusu');
    await addNote(db, 'e', 'Süt', 'm', 'Spor');
    expect(await listCategorySuggestions(db)).toEqual([
      { name: 'spor', key: 'spor', noteIds: ['b', 'a'], existingCategoryId: null },
      { name: 'MARKET', key: 'market', noteIds: ['c'], existingCategoryId: 'm' },
    ]);
  });

  it('kabul: kategori oluşturur, görünen notları taşır, düzeltme sayar; tekrar etkisizdir', async () => {
    await addNote(db, 'a', 'Koşu', INBOX_CATEGORY_ID, 'Spor');
    await addNote(db, 'b', 'Yüzme', INBOX_CATEGORY_ID, 'Spor');
    await addNote(db, 'x', 'Sonra gelen', INBOX_CATEGORY_ID, 'Spor');
    const result = await acceptCategorySuggestion(db, {
      name: 'Spor',
      noteIds: ['a', 'b'],
      newCategoryId: 'k-spor',
      now: T1,
    });
    expect(result).toEqual({
      ok: true,
      categoryId: 'k-spor',
      categoryName: 'Spor',
      created: true,
      moved: 2,
    });
    const a = await getNote(db, 'a');
    expect(a).toMatchObject({ categoryId: 'k-spor', suggestedCategory: null, updatedAt: T1 });
    // Kullanıcının görmediği not taşınmaz.
    expect((await getNote(db, 'x'))?.categoryId).toBe(INBOX_CATEGORY_ID);
    expect(await listCorrectionExamples(db)).toEqual([
      { text: 'Yüzme', categoryId: 'k-spor' },
      { text: 'Koşu', categoryId: 'k-spor' },
    ]);

    const again = await acceptCategorySuggestion(db, {
      name: 'spor',
      noteIds: ['a', 'b'],
      newCategoryId: 'k-baska',
      now: T1,
    });
    expect(again).toEqual({
      ok: true,
      categoryId: 'k-spor',
      categoryName: 'Spor',
      created: false,
      moved: 0,
    });
    expect((await listCategories(db)).map((category) => category.name)).toEqual([
      'Gelen Kutusu',
      'Market',
      'Spor',
    ]);
  });

  it('kabul: mevcut kategoriyi kullanır; Gelen Kutusu ve boş ad reddedilir', async () => {
    await addNote(db, 'a', 'Ekmek', INBOX_CATEGORY_ID, 'market');
    expect(
      await acceptCategorySuggestion(db, { name: 'market', noteIds: ['a'], newCategoryId: 'z', now: T1 }),
    ).toMatchObject({ ok: true, categoryId: 'm', created: false, moved: 1 });
    expect(
      await acceptCategorySuggestion(db, { name: 'GELEN KUTUSU', noteIds: [], newCategoryId: 'z', now: T1 }),
    ).toEqual({ ok: false, error: 'inbox' });
    expect(
      await acceptCategorySuggestion(db, { name: '  ', noteIds: [], newCategoryId: 'z', now: T1 }),
    ).toEqual({ ok: false, error: 'empty' });
  });

  it('yok sayma: not Gelen Kutusu’nda kalır, öneri bir daha listelenmez', async () => {
    await addNote(db, 'a', 'Koşu', INBOX_CATEGORY_ID, 'Spor');
    await dismissCategorySuggestion(db, ['a']);
    expect(await listCategorySuggestions(db)).toEqual([]);
    expect(await getNote(db, 'a')).toMatchObject({
      categoryId: INBOX_CATEGORY_ID,
      suggestedCategory: null,
    });
  });
});

describe('düzeltme örnekleri (BL-08)', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db, () => T0);
    await createCategory(db, { id: 'm', name: 'Market', createdAt: T0 });
    await createCategory(db, { id: 'e', name: 'Ev', createdAt: T0 });
  });

  afterEach(async () => {
    await db.close();
  });

  it('elle taşınan notlar en yeni önce örnek olur; öneri silinir', async () => {
    await addNote(db, 'a', 'Vitamin al', INBOX_CATEGORY_ID, 'Sağlık');
    await addNote(db, 'b', 'Ampul al', 'm');
    await moveNote(db, 'a', 'm', '2026-12-20T12:00:00.000Z');
    await moveNote(db, 'b', 'e', '2026-12-20T13:00:00.000Z');
    expect(await listCorrectionExamples(db)).toEqual([
      { text: 'Ampul al', categoryId: 'e' },
      { text: 'Vitamin al', categoryId: 'm' },
    ]);
    expect((await getNote(db, 'a'))?.suggestedCategory).toBeNull();
  });

  it('Gelen Kutusu’na taşıma, uzun metin ve silinen not örnek olmaz; sınır uygulanır', async () => {
    await addNote(db, 'a', 'Belirsiz', 'm');
    await moveNote(db, 'a', INBOX_CATEGORY_ID, T1);
    await addNote(db, 'b', 'u'.repeat(301), INBOX_CATEGORY_ID);
    await moveNote(db, 'b', 'e', T1);
    await addNote(db, 'c', 'Silinecek', INBOX_CATEGORY_ID);
    await moveNote(db, 'c', 'e', T1);
    await db.run('DELETE FROM notes WHERE id = ?', ['c']);
    expect(await listCorrectionExamples(db)).toEqual([]);

    for (let i = 0; i < CORRECTION_EXAMPLE_LIMIT + 2; i++) {
      await addNote(db, `r${i}`, `Not ${i}`, INBOX_CATEGORY_ID);
      await moveNote(db, `r${i}`, 'm', `2026-12-20T14:${String(i).padStart(2, '0')}:00.000Z`);
    }
    const examples = await listCorrectionExamples(db);
    expect(examples).toHaveLength(CORRECTION_EXAMPLE_LIMIT);
    expect(examples[0].text).toBe(`Not ${CORRECTION_EXAMPLE_LIMIT + 1}`);
  });
});
