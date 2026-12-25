/// <reference types="node" />
/**
 * @jest-environment node
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createCategory, deleteCategory } from '../categoryRepository';
import type { AppDatabase } from '../database';
import {
  createPendingInput,
  deleteOpenInput,
  listPendingInputs,
  listPendingInputsOldestFirst,
} from '../noteInputRepository';
import { listNotesByCategory, listRecentNotes } from '../noteRepository';
import { applyProcessingResult } from '../processingRepository';
import { INBOX_CATEGORY_ID, migrate } from '../schema';
import { openNodeDatabase } from '../testing/nodeDatabase';

// Sentetik örnek veriler; gerçek kullanıcı notu değildir.
const T0 = '2026-12-17T08:00:00.000Z';
const T1 = '2026-12-17T08:05:00.000Z';

function idGenerator(prefix = 'n') {
  let i = 0;
  return () => `${prefix}${++i}`;
}

async function seed(db: AppDatabase) {
  await migrate(db, () => T0);
  await createCategory(db, { id: 'm', name: 'Market', createdAt: T0 });
  await createCategory(db, { id: 'i', name: 'İş', createdAt: T0 });
  await createCategory(db, { id: 'e', name: 'Ev', createdAt: T0 });
  await createPendingInput(db, {
    id: 'in1',
    rawText: "Süt al, Zehra'ya mail at, çamaşırları kurut",
    createdAt: T0,
  });
}

const THREE_NOTES = [
  { text: 'Süt al', categoryId: 'm' },
  { text: "Zehra'ya mail at", categoryId: 'i' },
  { text: 'Çamaşırları kurut', categoryId: 'e' },
];

async function inputRow(db: AppDatabase, id: string) {
  return db.getFirst<{ status: string; processed_at: string | null; raw_text: string }>(
    'SELECT status, processed_at, raw_text FROM note_inputs WHERE id = ?',
    [id],
  );
}

async function noteCount(db: AppDatabase) {
  return (await db.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM notes'))?.n;
}

describe('applyProcessingResult', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await seed(db);
  });

  afterEach(async () => {
    await db.close();
  });

  it('notları kategorilerine yazar ve girişi işlenmiş yapar (AC-03)', async () => {
    const result = await applyProcessingResult(db, {
      inputId: 'in1',
      notes: THREE_NOTES,
      now: T1,
      newId: idGenerator(),
    });
    expect(result).toMatchObject({ kind: 'applied', created: 3, inInbox: 0 });
    expect((await listNotesByCategory(db, 'm')).map((n) => n.text)).toEqual(['Süt al']);
    expect((await listNotesByCategory(db, 'i')).map((n) => n.text)).toEqual(["Zehra'ya mail at"]);
    expect((await listNotesByCategory(db, 'e')).map((n) => n.text)).toEqual(['Çamaşırları kurut']);
    // Ham metin saklanır ama bekleyen listesinde görünmez (D-07).
    expect(await inputRow(db, 'in1')).toEqual({
      status: 'processed',
      processed_at: T1,
      raw_text: "Süt al, Zehra'ya mail at, çamaşırları kurut",
    });
    expect(await listPendingInputs(db)).toEqual([]);
  });

  it('son notlarda girişteki sırayı korur', async () => {
    await applyProcessingResult(db, { inputId: 'in1', notes: THREE_NOTES, now: T1, newId: idGenerator() });
    expect((await listRecentNotes(db)).map((n) => n.text)).toEqual([
      'Süt al',
      "Zehra'ya mail at",
      'Çamaşırları kurut',
    ]);
  });

  it('tür ve tarihi yazar; verilmezse not ve tarihsiz (ADR-018)', async () => {
    await applyProcessingResult(db, {
      inputId: 'in1',
      notes: [
        { text: 'Süt al', categoryId: 'm', kind: 'task', dueDate: '2026-12-21' },
        { text: 'Toplantı güzeldi', categoryId: 'i' },
      ],
      now: T1,
      newId: idGenerator(),
    });
    expect(
      (await listNotesByCategory(db, 'm')).map(({ kind, dueDate, completedAt }) => ({
        kind,
        dueDate,
        completedAt,
      })),
    ).toEqual([{ kind: 'task', dueDate: '2026-12-21', completedAt: null }]);
    expect((await listNotesByCategory(db, 'i'))[0]).toMatchObject({ kind: 'note', dueDate: null });
  });

  it('belirsiz (null) not Gelen Kutusu\'na gider (AC-04)', async () => {
    const result = await applyProcessingResult(db, {
      inputId: 'in1',
      notes: [
        { text: 'Süt al', categoryId: 'm' },
        { text: 'Kitabı geri ver', categoryId: null },
      ],
      now: T1,
      newId: idGenerator(),
    });
    expect(result).toMatchObject({ kind: 'applied', created: 2, inInbox: 1 });
    expect((await listNotesByCategory(db, INBOX_CATEGORY_ID)).map((n) => n.text)).toEqual([
      'Kitabı geri ver',
    ]);
  });

  it('bilinmeyen kategori kimliği Gelen Kutusu\'na gider, kategori oluşmaz (D-03, AC-24)', async () => {
    const before = (await db.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM categories'))?.n;
    await applyProcessingResult(db, {
      inputId: 'in1',
      notes: [{ text: 'Rapor yaz', categoryId: 'uydurma' }],
      now: T1,
      newId: idGenerator(),
    });
    expect((await listNotesByCategory(db, INBOX_CATEGORY_ID)).map((n) => n.text)).toEqual([
      'Rapor yaz',
    ]);
    expect((await db.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM categories'))?.n).toBe(
      before,
    );
  });

  it('işlem sırasında silinen kategorinin notu Gelen Kutusu\'na yazılır (D-08)', async () => {
    await deleteCategory(db, 'e');
    const result = await applyProcessingResult(db, {
      inputId: 'in1',
      notes: THREE_NOTES,
      now: T1,
      newId: idGenerator(),
    });
    expect(result).toMatchObject({ kind: 'applied', created: 3, inInbox: 1 });
    expect((await listNotesByCategory(db, INBOX_CATEGORY_ID)).map((n) => n.text)).toEqual([
      'Çamaşırları kurut',
    ]);
  });

  it('ikinci uygulama mükerrer not üretmez (ADR-010, AC-19)', async () => {
    await applyProcessingResult(db, { inputId: 'in1', notes: THREE_NOTES, now: T1, newId: idGenerator('a') });
    const second = await applyProcessingResult(db, {
      inputId: 'in1',
      notes: THREE_NOTES,
      now: T1,
      newId: idGenerator('b'),
    });
    expect(second).toEqual({ kind: 'discarded' });
    expect(await noteCount(db)).toBe(3);
  });

  it('silinmiş girişin geç sonucu atılır (D-01, AC-23)', async () => {
    expect(await deleteOpenInput(db, 'in1')).toBe(true);
    const result = await applyProcessingResult(db, {
      inputId: 'in1',
      notes: THREE_NOTES,
      now: T1,
      newId: idGenerator(),
    });
    expect(result).toEqual({ kind: 'discarded' });
    expect(await noteCount(db)).toBe(0);
  });

  it('işlenmiş giriş artık silinemez (bekleyen değil)', async () => {
    await applyProcessingResult(db, { inputId: 'in1', notes: THREE_NOTES, now: T1, newId: idGenerator() });
    expect(await deleteOpenInput(db, 'in1')).toBe(false);
  });

  it('yazım sırasında hata olursa hiçbir şey kalmaz, giriş bekler (atomik)', async () => {
    // Aynı kimlik iki kez üretilirse ikinci INSERT PRIMARY KEY hatası verir.
    await expect(
      applyProcessingResult(db, { inputId: 'in1', notes: THREE_NOTES, now: T1, newId: () => 'same' }),
    ).rejects.toThrow();
    expect(await noteCount(db)).toBe(0);
    expect((await inputRow(db, 'in1'))?.status).toBe('pending');
  });

  it('boş not listesini ve geçersiz zamanı reddeder', async () => {
    await expect(
      applyProcessingResult(db, { inputId: 'in1', notes: [], now: T1, newId: idGenerator() }),
    ).rejects.toThrow();
    await expect(
      applyProcessingResult(db, { inputId: 'in1', notes: THREE_NOTES, now: 'dün', newId: idGenerator() }),
    ).rejects.toThrow();
    expect((await inputRow(db, 'in1'))?.status).toBe('pending');
  });
});

describe('listPendingInputsOldestFirst', () => {
  it('yalnız bekleyenleri en eskisi önce listeler', async () => {
    const db = openNodeDatabase();
    await seed(db);
    await createPendingInput(db, { id: 'in2', rawText: 'Rapor yaz', createdAt: T1 });
    await createPendingInput(db, { id: 'in0', rawText: 'Eski giriş', createdAt: '2026-12-16T08:00:00.000Z' });
    await applyProcessingResult(db, { inputId: 'in1', notes: THREE_NOTES, now: T1, newId: idGenerator() });
    expect((await listPendingInputsOldestFirst(db)).map((i) => i.id)).toEqual(['in0', 'in2']);
    await db.close();
  });
});

describe('applyProcessingResult — dosya veritabanı', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'akilli-not-p2-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('notlar ve işlenmiş durum kapatıp açınca korunur; tekrar uygulama not eklemez', async () => {
    const path = join(dir, 'test.db');
    const first = openNodeDatabase(path);
    await seed(first);
    await applyProcessingResult(first, { inputId: 'in1', notes: THREE_NOTES, now: T1, newId: idGenerator('a') });
    await first.close();

    const second = openNodeDatabase(path);
    await migrate(second, () => T1);
    expect(await noteCount(second)).toBe(3);
    expect(await listPendingInputs(second)).toEqual([]);
    expect(
      await applyProcessingResult(second, { inputId: 'in1', notes: THREE_NOTES, now: T1, newId: idGenerator('b') }),
    ).toEqual({ kind: 'discarded' });
    expect(await noteCount(second)).toBe(3);
    await second.close();
  });
});
