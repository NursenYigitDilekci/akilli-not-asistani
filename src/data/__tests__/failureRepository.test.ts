/// <reference types="node" />
/**
 * @jest-environment node
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createCategory } from '../categoryRepository';
import type { AppDatabase } from '../database';
import { MAX_AUTO_ATTEMPTS, retryDelayMs } from '../../domain/noteInput';
import {
  createPendingInput,
  deleteOpenInput,
  getNextProcessableInput,
  getNextRetryAt,
  listFailedInputs,
  listPendingInputs,
  purgeProcessedInputs,
  recordFailure,
  retryFailedInput,
  saveFailedInputAsNote,
} from '../noteInputRepository';
import { listNotesByCategory } from '../noteRepository';
import { applyProcessingResult } from '../processingRepository';
import { INBOX_CATEGORY_ID, migrate } from '../schema';
import { openNodeDatabase } from '../testing/nodeDatabase';

// Sentetik örnek veriler; gerçek kullanıcı notu değildir.
const T0 = '2026-12-17T08:00:00.000Z';
const at = (seconds: number) => new Date(Date.parse(T0) + seconds * 1000).toISOString();
const delayMs = (n: number) => retryDelayMs(n, 2000);

async function fail(db: AppDatabase, inputId: string, reason: 'error' | 'timeout' | 'malformed', now: string) {
  return recordFailure(db, { inputId, reason, now, maxAttempts: MAX_AUTO_ATTEMPTS, delayMs });
}

async function row(db: AppDatabase, id: string) {
  return db.getFirst<{
    status: string;
    attempt_count: number;
    next_attempt_at: string | null;
    last_error: string | null;
  }>('SELECT status, attempt_count, next_attempt_at, last_error FROM note_inputs WHERE id = ?', [id]);
}

describe('retryDelayMs', () => {
  it('artan bekleme üretir: 2, 4, 8 sn', () => {
    expect([1, 2, 3].map((n) => retryDelayMs(n, 2000))).toEqual([2000, 4000, 8000]);
  });
});

describe('işlenemedi akışı (P3)', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db, () => T0);
    await createCategory(db, { id: 'm', name: 'Market', createdAt: T0 });
    await createPendingInput(db, { id: 'a', rawText: '  Süt al  ', createdAt: T0 });
  });

  afterEach(async () => {
    await db.close();
  });

  it('hata/zaman aşımında artan beklemeyle tekrar dener, 3. hatada işlenemedi olur (D-02)', async () => {
    expect(await fail(db, 'a', 'error', at(0))).toEqual({
      kind: 'retry',
      attemptCount: 1,
      nextAttemptAt: at(2),
    });
    // Bekleme dolmadan işlenebilir giriş yok; en yakın deneme zamanı bilinir.
    expect(await getNextProcessableInput(db, at(1))).toBeNull();
    expect(await getNextRetryAt(db, at(1))).toBe(at(2));
    expect((await getNextProcessableInput(db, at(2)))?.id).toBe('a');

    expect(await fail(db, 'a', 'timeout', at(2))).toEqual({
      kind: 'retry',
      attemptCount: 2,
      nextAttemptAt: at(6),
    });
    expect(await fail(db, 'a', 'error', at(6))).toEqual({ kind: 'failed', attemptCount: 3 });
    expect(await row(db, 'a')).toEqual({
      status: 'failed',
      attempt_count: 3,
      next_attempt_at: null,
      last_error: 'error',
    });
    expect(await listPendingInputs(db)).toEqual([]);
    expect((await listFailedInputs(db)).map((i) => [i.id, i.lastError])).toEqual([['a', 'error']]);
  });

  it('bozuk yanıt doğrudan işlenemedi olur (D-03)', async () => {
    expect(await fail(db, 'a', 'malformed', at(0))).toEqual({ kind: 'failed', attemptCount: 1 });
    expect((await row(db, 'a'))?.status).toBe('failed');
  });

  it('silinmiş girişte hata kaydı hiçbir şey yapmaz', async () => {
    await deleteOpenInput(db, 'a');
    expect(await fail(db, 'a', 'error', at(0))).toEqual({ kind: 'gone' });
  });

  it('tekrar denemede bekleyen giriş işlenince bekleme alanları temizlenir', async () => {
    await fail(db, 'a', 'error', at(0));
    const result = await applyProcessingResult(db, {
      inputId: 'a',
      notes: [{ text: 'Süt al', categoryId: 'm' }],
      now: at(3),
      newId: () => 'n1',
    });
    expect(result.kind).toBe('applied');
    expect(await row(db, 'a')).toMatchObject({ status: 'processed', next_attempt_at: null });
  });

  it('«Tekrar dene» sayacı sıfırlar; iki kez basmak tek etki üretir (AC-25, T26)', async () => {
    await fail(db, 'a', 'malformed', at(0));
    expect(await retryFailedInput(db, 'a')).toBe(true);
    expect(await retryFailedInput(db, 'a')).toBe(false);
    expect(await row(db, 'a')).toEqual({
      status: 'pending',
      attempt_count: 0,
      next_attempt_at: null,
      last_error: null,
    });
    // Bekleyen giriş «Tekrar dene» ile değişmez.
    expect(await retryFailedInput(db, 'a')).toBe(false);
  });

  it('«Not olarak kaydet» ham metni tek not olarak Gelen Kutusu\'na yazar; kart kalkar (AC-25)', async () => {
    await fail(db, 'a', 'malformed', at(0));
    expect(await saveFailedInputAsNote(db, { id: 'a', noteId: 'n1', now: at(5) })).toBe(true);
    // İkinci basış mükerrer not üretmez.
    expect(await saveFailedInputAsNote(db, { id: 'a', noteId: 'n2', now: at(6) })).toBe(false);
    expect((await listNotesByCategory(db, INBOX_CATEGORY_ID)).map((n) => n.text)).toEqual(['Süt al']);
    expect(await listFailedInputs(db)).toEqual([]);
    expect((await row(db, 'a'))?.status).toBe('processed');
  });

  it('«Not olarak kaydet» bekleyen girişte çalışmaz', async () => {
    expect(await saveFailedInputAsNote(db, { id: 'a', noteId: 'n1', now: at(5) })).toBe(false);
    expect(await listNotesByCategory(db, INBOX_CATEGORY_ID)).toEqual([]);
  });

  it('işlenemedi girişi silinebilir; işlenmiş giriş bu yoldan silinmez', async () => {
    await fail(db, 'a', 'malformed', at(0));
    expect(await deleteOpenInput(db, 'a')).toBe(true);
    await createPendingInput(db, { id: 'b', rawText: 'Rapor yaz', createdAt: T0 });
    await applyProcessingResult(db, {
      inputId: 'b',
      notes: [{ text: 'Rapor yaz', categoryId: null }],
      now: at(1),
      newId: () => 'n1',
    });
    expect(await deleteOpenInput(db, 'b')).toBe(false);
  });

  it('işlenemedi kartının tekrar denemesi tek sonuç kümesi üretir (T26)', async () => {
    await fail(db, 'a', 'malformed', at(0));
    await retryFailedInput(db, 'a');
    const apply = () =>
      applyProcessingResult(db, {
        inputId: 'a',
        notes: [{ text: 'Süt al', categoryId: 'm' }],
        now: at(2),
        newId: (() => {
          let i = 0;
          return () => `x${Math.random()}${++i}`;
        })(),
      });
    await apply();
    await apply();
    expect((await listNotesByCategory(db, 'm')).length).toBe(1);
  });
});

describe('D-07: 30 günlük ham metin temizliği (T30)', () => {
  it('işlenmiş ham metni 30 gün sonra siler, notlara ve açık girişlere dokunmaz', async () => {
    const db = openNodeDatabase();
    await migrate(db, () => T0);
    await createCategory(db, { id: 'm', name: 'Market', createdAt: T0 });
    await createPendingInput(db, { id: 'old', rawText: 'Süt al', createdAt: T0 });
    await createPendingInput(db, { id: 'recent', rawText: 'Peynir al', createdAt: T0 });
    await createPendingInput(db, { id: 'waiting', rawText: 'Bekleyen', createdAt: T0 });
    await createPendingInput(db, { id: 'broken', rawText: 'Bozuk', createdAt: T0 });
    await applyProcessingResult(db, {
      inputId: 'old',
      notes: [{ text: 'Süt al', categoryId: 'm' }],
      now: '2026-11-01T00:00:00.000Z',
      newId: () => 'n-old',
    });
    await applyProcessingResult(db, {
      inputId: 'recent',
      notes: [{ text: 'Peynir al', categoryId: 'm' }],
      now: '2026-12-10T00:00:00.000Z',
      newId: () => 'n-recent',
    });
    await recordFailure(db, {
      inputId: 'broken',
      reason: 'malformed',
      now: '2026-10-01T00:00:00.000Z',
      maxAttempts: 3,
      delayMs,
    });

    // Saat simülasyonu: 17.12.2026 → sınır 17.11.2026.
    expect(await purgeProcessedInputs(db, '2026-12-17T00:00:00.000Z', 30)).toBe(1);
    const ids = await db.getAll<{ id: string }>('SELECT id FROM note_inputs ORDER BY id');
    expect(ids.map((r) => r.id)).toEqual(['broken', 'recent', 'waiting']);
    // Notlar kalır; silinen not ham metinden yeniden üretilmez.
    expect((await listNotesByCategory(db, 'm')).map((n) => n.id).sort()).toEqual(['n-old', 'n-recent']);
    expect(await purgeProcessedInputs(db, '2026-12-17T00:00:00.000Z', 30)).toBe(0);
    await db.close();
  });
});

describe('migration 3 — dosya veritabanı', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'akilli-not-p3-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('sürüm 2\'deki bekleyen ve işlenmiş girişler korunur; deneme durumu kapat/aç sonrası kalır', async () => {
    const path = join(dir, 'test.db');
    const first = openNodeDatabase(path);
    await migrate(first, () => T0, 2);
    await first.run(
      `INSERT INTO note_inputs (id, raw_text, status, created_at, processed_at) VALUES
       ('p', 'Bekleyen', 'pending', ?, NULL), ('d', 'İşlenmiş', 'processed', ?, ?)`,
      [T0, T0, T0],
    );
    await migrate(first, () => T0);
    await recordFailure(first, { inputId: 'p', reason: 'timeout', now: at(0), maxAttempts: 3, delayMs });
    await first.close();

    const second = openNodeDatabase(path);
    await migrate(second, () => T0);
    expect(await row(second, 'p')).toEqual({
      status: 'pending',
      attempt_count: 1,
      next_attempt_at: at(2),
      last_error: 'timeout',
    });
    expect((await row(second, 'd'))?.status).toBe('processed');
    await second.close();
  });
});
