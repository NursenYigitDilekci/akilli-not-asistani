/// <reference types="node" />
/**
 * @jest-environment node
 */
import { createCategory, deleteCategory } from '../../data/categoryRepository';
import type { AppDatabase } from '../../data/database';
import { createPendingInput, deletePendingInput, listPendingInputs } from '../../data/noteInputRepository';
import { listNotesByCategory, listRecentNotes } from '../../data/noteRepository';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { createMockProcessor } from '../mockProcessor';
import type { NoteProcessor, ProcessRequest } from '../processor';
import { createProcessingQueue, type QueueState } from '../processingQueue';

// Sentetik örnek veriler; gerçek kullanıcı notu değildir.
const T0 = '2026-12-17T08:00:00.000Z';

function deps(db: AppDatabase, processor: NoteProcessor, states: QueueState[] = []) {
  let n = 0;
  let clock = Date.parse('2026-12-17T09:00:00.000Z');
  return {
    db,
    processor,
    now: () => new Date((clock += 1000)).toISOString(),
    newId: () => `note-${++n}`,
    onChange: (state: QueueState) => states.push(state),
  };
}

let inputSeq = 0;
async function addInput(db: AppDatabase, rawText: string, id = `in-${++inputSeq}`) {
  await createPendingInput(db, {
    id,
    rawText,
    createdAt: new Date(Date.parse(T0) + inputSeq * 1000).toISOString(),
  });
  return id;
}

/** process çağrısını dışarıdan bitirilebilen işlemci (yarış senaryoları için). */
function controllableProcessor() {
  const calls: { request: ProcessRequest; resolve: (value: unknown) => void; reject: (e: Error) => void }[] = [];
  const processor: NoteProcessor = {
    kind: 'mock',
    process: (request) =>
      new Promise((resolve, reject) => {
        calls.push({ request, resolve, reject });
      }),
  };
  return { processor, calls };
}

async function flush() {
  for (let i = 0; i < 20; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

describe('işleme kuyruğu (mock ile uçtan uca)', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db, () => T0);
    await createCategory(db, { id: 'm', name: 'Market', createdAt: T0 });
    await createCategory(db, { id: 'i', name: 'İş', createdAt: T0 });
    await createCategory(db, { id: 'e', name: 'Ev', createdAt: T0 });
  });

  afterEach(async () => {
    await db.close();
  });

  it('PRD örneklerini işler: T02, T03, T04, T27', async () => {
    await addInput(db, 'Süt al');
    await addInput(db, "Süt al, Zehra'ya mail at, çamaşırları kurut");
    await addInput(db, 'Süt al, kitabı geri ver');
    await addInput(db, 'Süt ve ekmek al');

    const queue = createProcessingQueue(deps(db, createMockProcessor({ delayMs: 0 })));
    await queue.run();

    expect(await listPendingInputs(db)).toEqual([]);
    expect((await listNotesByCategory(db, 'm')).map((n) => n.text).sort()).toEqual(
      ['Süt al', 'Süt al', 'Süt al', 'Süt ve ekmek al'].sort(),
    );
    expect((await listNotesByCategory(db, 'i')).map((n) => n.text)).toEqual(["Zehra'ya mail at"]);
    expect((await listNotesByCategory(db, 'e')).map((n) => n.text)).toEqual(['Çamaşırları kurut']);
    expect((await listNotesByCategory(db, INBOX_CATEGORY_ID)).map((n) => n.text)).toEqual([
      'Kitabı geri ver',
    ]);
    expect(queue.getState().lastOutcome).toEqual({
      kind: 'applied',
      inputId: expect.any(String),
      created: 1,
      inInbox: 0,
    });
  });

  it('T05: #bilinmeyen işaretli not Gelen Kutusu\'na, kategori oluşmaz', async () => {
    await addInput(db, 'Süt al, rapor yaz #bilinmeyen');
    const queue = createProcessingQueue(deps(db, createMockProcessor({ delayMs: 0 })));
    await queue.run();
    expect((await listNotesByCategory(db, 'm')).map((n) => n.text)).toEqual(['Süt al']);
    expect((await listNotesByCategory(db, INBOX_CATEGORY_ID)).map((n) => n.text)).toEqual([
      'Rapor yaz #bilinmeyen',
    ]);
    const count = await db.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
    expect(count?.n).toBe(4);
  });

  it('girişleri kayıt sırasıyla işler ve durumu bildirir', async () => {
    const first = await addInput(db, 'Süt al');
    const second = await addInput(db, 'Rapor yaz');
    const states: QueueState[] = [];
    await createProcessingQueue(deps(db, createMockProcessor({ delayMs: 0 }), states)).run();
    expect(states.map((s) => s.processingId)).toEqual([first, null, second, null]);
    expect(states.at(-1)?.version).toBe(2);
    expect(states.every((s) => s.processorKind === 'mock')).toBe(true);
  });

  it('bozuk yanıtta giriş bekler, not oluşmaz, aynı oturumda tekrar denenmez', async () => {
    const bad = await addInput(db, 'Süt al #bozuk');
    const good = await addInput(db, 'Rapor yaz');
    const processor = createMockProcessor({ delayMs: 0 });
    const spy = jest.spyOn(processor, 'process');
    const queue = createProcessingQueue(deps(db, processor));

    await queue.run();
    expect((await listPendingInputs(db)).map((i) => i.id)).toEqual([bad]);
    expect(queue.getState().failedIds.has(bad)).toBe(true);
    expect((await listNotesByCategory(db, 'i')).map((n) => n.text)).toEqual(['Rapor yaz']);
    expect((await listRecentNotes(db)).length).toBe(1);

    await queue.run();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(good).toBeDefined();
  });

  it('işlemci hata verirse giriş kaybolmaz; yeni oturumda tekrar denenir', async () => {
    const id = await addInput(db, 'Süt al');
    const failing: NoteProcessor = {
      kind: 'mock',
      process: () => Promise.reject(new Error('servis yok')),
    };
    const queue = createProcessingQueue(deps(db, failing));
    await queue.run();
    expect(queue.getState().lastOutcome).toEqual({ kind: 'failed', inputId: id, reason: 'error' });
    expect((await listPendingInputs(db)).map((i) => i.id)).toEqual([id]);

    // Uygulama yeniden açıldı: yeni kuyruk, bu kez çalışan işlemci.
    await createProcessingQueue(deps(db, createMockProcessor({ delayMs: 0 }))).run();
    expect(await listPendingInputs(db)).toEqual([]);
    expect((await listNotesByCategory(db, 'm')).map((n) => n.text)).toEqual(['Süt al']);
  });

  it('T17: işlem sürerken kaydedilen giriş de aynı turun ardından işlenir', async () => {
    const { processor, calls } = controllableProcessor();
    const queue = createProcessingQueue(deps(db, processor));
    await addInput(db, 'Süt al');
    const done = queue.run();
    await flush();
    expect(calls).toHaveLength(1);

    // İşlem sürerken yeni giriş kaydedilir ve kuyruk tekrar tetiklenir.
    const later = await addInput(db, 'Rapor yaz');
    const again = queue.run();
    expect(again).toBe(done);

    calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
    await flush();
    expect(calls).toHaveLength(2);
    expect(calls[1].request.inputId).toBe(later);
    calls[1].resolve({ notes: [{ text: 'Rapor yaz', categoryId: 'i' }] });
    await done;
    expect(await listPendingInputs(db)).toEqual([]);
  });

  it('paralel run() çağrıları aynı girişi iki kez işlemez', async () => {
    const { processor, calls } = controllableProcessor();
    const queue = createProcessingQueue(deps(db, processor));
    await addInput(db, 'Süt al');
    const runs = [queue.run(), queue.run(), queue.run()];
    await flush();
    expect(calls).toHaveLength(1);
    calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
    await Promise.all(runs);
    expect(calls).toHaveLength(1);
    expect((await listRecentNotes(db)).length).toBe(1);
  });

  it('işlem sürerken silinen girişin sonucu atılır (D-01, T25)', async () => {
    const { processor, calls } = controllableProcessor();
    const queue = createProcessingQueue(deps(db, processor));
    const id = await addInput(db, 'Süt al');
    const done = queue.run();
    await flush();
    await deletePendingInput(db, id);
    calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
    await done;
    expect(queue.getState().lastOutcome).toEqual({ kind: 'discarded', inputId: id });
    expect(await listRecentNotes(db)).toEqual([]);
  });

  it('işlem sürerken hedef kategori silinirse not Gelen Kutusu\'na yazılır (D-08)', async () => {
    const { processor, calls } = controllableProcessor();
    const queue = createProcessingQueue(deps(db, processor));
    await addInput(db, 'Çamaşırları kurut');
    const done = queue.run();
    await flush();
    await deleteCategory(db, 'e');
    calls[0].resolve({ notes: [{ text: 'Çamaşırları kurut', categoryId: 'e' }] });
    await done;
    expect((await listNotesByCategory(db, INBOX_CATEGORY_ID)).map((n) => n.text)).toEqual([
      'Çamaşırları kurut',
    ]);
  });

  it('işlemciye Gelen Kutusu gönderilmez, kullanıcı kategorileri gönderilir', async () => {
    const { processor, calls } = controllableProcessor();
    const queue = createProcessingQueue(deps(db, processor));
    const id = await addInput(db, 'Süt al');
    const done = queue.run();
    await flush();
    const { categories, ...rest } = calls[0].request;
    expect(rest).toEqual({ inputId: id, rawText: 'Süt al' });
    // Aynı anda oluşturulan kategoriler kimliğe göre sıralanır; sıra sözleşmenin parçası değil.
    expect([...categories].sort((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: 'e', name: 'Ev' },
      { id: 'i', name: 'İş' },
      { id: 'm', name: 'Market' },
    ]);
    calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
    await done;
  });

  it('dispose sonrası yeni tur başlamaz ve durum bildirilmez', async () => {
    const states: QueueState[] = [];
    const queue = createProcessingQueue(deps(db, createMockProcessor({ delayMs: 0 }), states));
    queue.dispose();
    await addInput(db, 'Süt al');
    await queue.run();
    expect(states).toEqual([]);
    expect((await listPendingInputs(db)).length).toBe(1);
  });
});
