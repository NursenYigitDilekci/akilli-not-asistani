/// <reference types="node" />
/**
 * @jest-environment node
 */
import { createCategory, deleteCategory } from '../../data/categoryRepository';
import type { AppDatabase } from '../../data/database';
import {
  createPendingInput,
  deleteOpenInput,
  listFailedInputs,
  listPendingInputs,
} from '../../data/noteInputRepository';
import { listNotesByCategory, listRecentNotes, moveNote } from '../../data/noteRepository';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { inputFailureMessage, MAX_AI_TEXT_LENGTH } from '../../domain/noteInput';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { createMockProcessor } from '../mockProcessor';
import { ProcessorAuthError, type NoteProcessor, type ProcessRequest } from '../processor';
import {
  createProcessingQueue,
  type ProcessingQueueDeps,
  type QueueState,
  type Timers,
} from '../processingQueue';

// Sentetik örnek veriler; gerçek kullanıcı notu değildir.
const T0 = '2026-12-17T08:00:00.000Z';

/** Elle ilerletilen saat ve zamanlayıcılar: beklemeler gerçek zaman harcamaz. */
function fakeClock() {
  let nowMs = Date.parse('2026-12-17T09:00:00.000Z');
  let seq = 0;
  const pending = new Map<number, { at: number; callback: () => void }>();
  const timers: Timers = {
    setTimeout: (callback, ms) => {
      const id = ++seq;
      pending.set(id, { at: nowMs + ms, callback });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimeout: (handle) => {
      pending.delete(handle as unknown as number);
    },
  };
  return {
    timers,
    now: () => new Date(nowMs).toISOString(),
    pendingDelays: () => [...pending.values()].map((t) => t.at - nowMs).sort((a, b) => a - b),
    /** Saati ilerletir ve süresi dolan zamanlayıcıları çalıştırır. */
    advance(ms: number) {
      nowMs += ms;
      for (const [id, timer] of [...pending.entries()]) {
        if (timer.at <= nowMs) {
          pending.delete(id);
          timer.callback();
        }
      }
    },
  };
}

type Clock = ReturnType<typeof fakeClock>;

function makeDeps(
  db: AppDatabase,
  processor: NoteProcessor,
  clock: Clock,
  extra: Partial<ProcessingQueueDeps> = {},
): ProcessingQueueDeps & { states: QueueState[] } {
  let n = 0;
  const states: QueueState[] = [];
  return {
    db,
    processor,
    now: clock.now,
    newId: () => `note-${++n}`,
    onChange: (state) => states.push(state),
    timers: clock.timers,
    states,
    ...extra,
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

/** process çağrısını dışarıdan bitirilebilen işlemci (yarış ve zaman aşımı senaryoları için). */
function controllableProcessor(
  options: { requiresNetwork?: boolean; requiresSignIn?: boolean } = {},
) {
  const calls: {
    request: ProcessRequest;
    resolve: (value: unknown) => void;
    reject: (e: Error) => void;
  }[] = [];
  const processor: NoteProcessor = {
    kind: 'mock',
    requiresNetwork: options.requiresNetwork ?? false,
    requiresSignIn: options.requiresSignIn ?? false,
    timeoutMs: 5000,
    process: (request) =>
      new Promise((resolve, reject) => {
        calls.push({ request, resolve, reject });
      }),
  };
  return { processor, calls };
}

function failingProcessor(): NoteProcessor & { calls: number } {
  const processor = {
    kind: 'mock' as const,
    requiresNetwork: false,
    requiresSignIn: false,
    timeoutMs: 5000,
    calls: 0,
    process: () => {
      processor.calls += 1;
      return Promise.reject(new Error('servis yok'));
    },
  };
  return processor;
}

async function flush() {
  for (let i = 0; i < 30; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

async function attemptCount(db: AppDatabase, id: string) {
  return db.getFirst<{ attempt_count: number; status: string }>(
    'SELECT attempt_count, status FROM note_inputs WHERE id = ?',
    [id],
  );
}

describe('işleme kuyruğu', () => {
  let db: AppDatabase;
  let clock: Clock;

  beforeEach(async () => {
    db = openNodeDatabase();
    clock = fakeClock();
    await migrate(db, () => T0);
    await createCategory(db, { id: 'm', name: 'Market', createdAt: T0 });
    await createCategory(db, { id: 'i', name: 'İş', createdAt: T0 });
    await createCategory(db, { id: 'e', name: 'Ev', createdAt: T0 });
  });

  afterEach(async () => {
    await db.close();
  });

  describe('mock ile uçtan uca (P2)', () => {
    it('PRD örneklerini işler: T02, T03, T04, T27', async () => {
      await addInput(db, 'Süt al');
      await addInput(db, "Süt al, Zehra'ya mail at, çamaşırları kurut");
      await addInput(db, 'Süt al, kitabı geri ver');
      await addInput(db, 'Süt ve ekmek al');

      const queue = createProcessingQueue(makeDeps(db, createMockProcessor({ delayMs: 0 }), clock));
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
        noteIds: [expect.any(String)],
      });
    });

    it('sınırı aşan metin işlemciye gönderilmez; nedeni açıkça «çok uzun» olur (ADR-031)', async () => {
      const id = await addInput(db, 'a'.repeat(MAX_AI_TEXT_LENGTH + 1));
      const processor = createMockProcessor({ delayMs: 0 });
      const process = jest.spyOn(processor, 'process');
      const queue = createProcessingQueue(makeDeps(db, processor, clock));
      await queue.run();
      expect(process).not.toHaveBeenCalled();
      expect(queue.getState().lastOutcome).toEqual({ kind: 'failed', inputId: id, reason: 'too_long' });
      const [failed] = await listFailedInputs(db);
      expect(inputFailureMessage(failed)).toMatch(/kadar uzun/);
    });

    it("T05: #bilinmeyen işaretli not Gelen Kutusu'na, kategori oluşmaz", async () => {
      await addInput(db, 'Süt al, rapor yaz #bilinmeyen');
      await createProcessingQueue(makeDeps(db, createMockProcessor({ delayMs: 0 }), clock)).run();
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
      const deps = makeDeps(db, createMockProcessor({ delayMs: 0 }), clock);
      await createProcessingQueue(deps).run();
      expect(deps.states.map((s) => s.processingId)).toEqual([first, null, second, null]);
      expect(deps.states.at(-1)?.version).toBe(2);
      expect(deps.states.every((s) => s.processorKind === 'mock')).toBe(true);
    });

    it('T17: işlem sürerken kaydedilen giriş de aynı turun ardından işlenir', async () => {
      const { processor, calls } = controllableProcessor();
      const queue = createProcessingQueue(makeDeps(db, processor, clock));
      await addInput(db, 'Süt al');
      const done = queue.run();
      await flush();
      expect(calls).toHaveLength(1);

      const later = await addInput(db, 'Rapor yaz');
      expect(queue.run()).toBe(done);

      calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
      await flush();
      expect(calls).toHaveLength(2);
      expect(calls[1].request.inputId).toBe(later);
      calls[1].resolve({ notes: [{ text: 'Rapor yaz', categoryId: 'i' }] });
      await done;
      expect(await listPendingInputs(db)).toEqual([]);
    });

    it('elle düzeltilen notları örnek olarak gönderir; örnek yoksa alan gönderilmez (BL-08)', async () => {
      const { processor, calls } = controllableProcessor();
      const queue = createProcessingQueue(makeDeps(db, processor, clock));
      await addInput(db, 'Vitamin al');
      let done = queue.run();
      await flush();
      expect(calls[0].request.examples).toBeUndefined();
      calls[0].resolve({ notes: [{ text: 'Vitamin al', categoryId: null }] });
      await done;

      const [note] = await listNotesByCategory(db, INBOX_CATEGORY_ID);
      await moveNote(db, note.id, 'm', clock.now());
      await addInput(db, 'Magnezyum al');
      done = queue.run();
      await flush();
      expect(calls[1].request.examples).toEqual([{ text: 'Vitamin al', categoryId: 'm' }]);
      calls[1].resolve({ notes: [{ text: 'Magnezyum al', categoryId: 'm' }] });
      await done;
    });

    it('paralel run() çağrıları aynı girişi iki kez işlemez', async () => {
      const { processor, calls } = controllableProcessor();
      const queue = createProcessingQueue(makeDeps(db, processor, clock));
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
      const queue = createProcessingQueue(makeDeps(db, processor, clock));
      const id = await addInput(db, 'Süt al');
      const done = queue.run();
      await flush();
      await deleteOpenInput(db, id);
      calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
      await done;
      expect(queue.getState().lastOutcome).toEqual({ kind: 'discarded', inputId: id });
      expect(await listRecentNotes(db)).toEqual([]);
    });

    it("işlem sürerken hedef kategori silinirse not Gelen Kutusu'na yazılır (D-08, T28)", async () => {
      const { processor, calls } = controllableProcessor();
      const queue = createProcessingQueue(makeDeps(db, processor, clock));
      await addInput(db, 'Çamaşırları kurut');
      const done = queue.run();
      await flush();
      await deleteCategory(db, 'e');
      calls[0].resolve({ notes: [{ text: 'Çamaşırları kurut', categoryId: 'e' }] });
      await done;
      expect((await listNotesByCategory(db, INBOX_CATEGORY_ID)).map((n) => n.text)).toEqual([
        'Çamaşırları kurut',
      ]);
      expect(await db.getFirst('SELECT id FROM categories WHERE id = ?', ['e'])).toBeNull();
    });

    it('işlemciye Gelen Kutusu gönderilmez, kullanıcı kategorileri gönderilir', async () => {
      const { processor, calls } = controllableProcessor();
      const queue = createProcessingQueue(makeDeps(db, processor, clock));
      const id = await addInput(db, 'Süt al');
      const done = queue.run();
      await flush();
      const { categories, ...rest } = calls[0].request;
      expect(rest).toEqual({
        inputId: id,
        rawText: 'Süt al',
        today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      });
      // Aynı anda oluşturulan kategoriler kimliğe göre sıralanır; sıra sözleşmenin parçası değil.
      expect([...categories].sort((a, b) => a.id.localeCompare(b.id))).toEqual([
        { id: 'e', name: 'Ev' },
        { id: 'i', name: 'İş' },
        { id: 'm', name: 'Market' },
      ]);
      calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
      await done;
    });
  });

  describe('hata, tekrar deneme ve zaman aşımı (P3)', () => {
    it('bozuk yanıt doğrudan işlenemedi olur, tekrar denenmez (D-03)', async () => {
      const bad = await addInput(db, 'Süt al #bozuk');
      const good = await addInput(db, 'Rapor yaz');
      const processor = createMockProcessor({ delayMs: 0 });
      const spy = jest.spyOn(processor, 'process');
      const queue = createProcessingQueue(makeDeps(db, processor, clock));

      await queue.run();
      expect((await listFailedInputs(db)).map((i) => [i.id, i.lastError])).toEqual([
        [bad, 'malformed'],
      ]);
      expect(await listPendingInputs(db)).toEqual([]);
      expect((await listNotesByCategory(db, 'i')).map((n) => n.text)).toEqual(['Rapor yaz']);
      expect(queue.getState().lastOutcome).toMatchObject({ kind: 'applied', inputId: good });

      await queue.run();
      expect(spy).toHaveBeenCalledTimes(2);
      expect(clock.pendingDelays()).toEqual([]);
    });

    it('servis hatasında 3 kez artan beklemeyle dener, sonra işlenemedi (D-02, T06)', async () => {
      const id = await addInput(db, 'Süt al');
      const processor = failingProcessor();
      const queue = createProcessingQueue(makeDeps(db, processor, clock));

      await queue.run();
      expect(processor.calls).toBe(1);
      expect(await attemptCount(db, id)).toEqual({ attempt_count: 1, status: 'pending' });
      expect(queue.getState().lastOutcome).toMatchObject({ kind: 'retrying', attemptCount: 1 });
      expect(clock.pendingDelays()).toEqual([2000]);

      // Bekleme dolmadan tetikleme denemeyi öne çekmez.
      await queue.run();
      expect(processor.calls).toBe(1);

      clock.advance(2000);
      await flush();
      expect(processor.calls).toBe(2);
      expect(clock.pendingDelays()).toEqual([4000]);

      clock.advance(4000);
      await flush();
      expect(processor.calls).toBe(3);
      expect(await attemptCount(db, id)).toEqual({ attempt_count: 3, status: 'failed' });
      expect(queue.getState().lastOutcome).toEqual({ kind: 'failed', inputId: id, reason: 'error' });
      expect(clock.pendingDelays()).toEqual([]);
      // Girdi kaybolmaz.
      expect((await listFailedInputs(db)).map((i) => i.rawText)).toEqual(['Süt al']);
    });

    it('zaman aşımında geç yanıt yok sayılır ve deneme sayılır (T06)', async () => {
      const { processor, calls } = controllableProcessor();
      const queue = createProcessingQueue(makeDeps(db, processor, clock));
      const id = await addInput(db, 'Süt al');
      const done = queue.run();
      await flush();
      clock.advance(5000);
      await done;
      expect(queue.getState().lastOutcome).toMatchObject({
        kind: 'retrying',
        reason: 'timeout',
        attemptCount: 1,
      });
      // Geç gelen yanıt uygulanmaz.
      calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
      await flush();
      expect(await listRecentNotes(db)).toEqual([]);
      expect(await attemptCount(db, id)).toEqual({ attempt_count: 1, status: 'pending' });
    });

    it('deneme sayacı uygulama yeniden açılınca korunur', async () => {
      const id = await addInput(db, 'Süt al');
      const first = createProcessingQueue(makeDeps(db, failingProcessor(), clock));
      await first.run();
      first.dispose();
      expect(clock.pendingDelays()).toEqual([]);

      // Yeni oturum, bekleme süresi dolmadan: işlenmez, zamanlayıcı kurulur.
      const second = createProcessingQueue(
        makeDeps(db, createMockProcessor({ delayMs: 0 }), clock),
      );
      await second.run();
      expect(await attemptCount(db, id)).toEqual({ attempt_count: 1, status: 'pending' });
      clock.advance(2000);
      await flush();
      expect(await listPendingInputs(db)).toEqual([]);
      expect((await listNotesByCategory(db, 'm')).map((n) => n.text)).toEqual(['Süt al']);
    });

    it('beklemedeki giriş, sıradaki girişlerin işlenmesini engellemez', async () => {
      await addInput(db, 'Süt al #hata');
      await addInput(db, 'Rapor yaz');
      await createProcessingQueue(makeDeps(db, createMockProcessor({ delayMs: 0 }), clock)).run();
      expect((await listNotesByCategory(db, 'i')).map((n) => n.text)).toEqual(['Rapor yaz']);
      expect((await listPendingInputs(db)).map((i) => i.rawText)).toEqual(['Süt al #hata']);
    });
  });

  describe('çevrimdışı (D-02, T18)', () => {
    it('internet gerektiren işlemci çevrimdışıyken çağrılmaz; deneme hakkı harcanmaz', async () => {
      const { processor, calls } = controllableProcessor({ requiresNetwork: true });
      let online = false;
      const queue = createProcessingQueue(
        makeDeps(db, processor, clock, { isOnline: async () => online }),
      );
      const id = await addInput(db, 'Süt al');

      await queue.run();
      expect(calls).toHaveLength(0);
      expect(queue.getState().offline).toBe(true);
      expect(await attemptCount(db, id)).toEqual({ attempt_count: 0, status: 'pending' });

      online = true;
      const done = queue.run();
      await flush();
      expect(calls).toHaveLength(1);
      expect(queue.getState().offline).toBe(false);
      calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
      await done;
      expect(await listPendingInputs(db)).toEqual([]);
    });

    it('bağlantı kontrolü hata verirse çevrimdışı sayılır', async () => {
      const { processor, calls } = controllableProcessor({ requiresNetwork: true });
      const queue = createProcessingQueue(
        makeDeps(db, processor, clock, { isOnline: () => Promise.reject(new Error('x')) }),
      );
      await addInput(db, 'Süt al');
      await queue.run();
      expect(calls).toHaveLength(0);
      expect(queue.getState().offline).toBe(true);
    });
  });

  describe('giriş gerektiren işlemci (D-09, P4)', () => {
    it('oturum yokken çağrılmaz, «giriş bekleniyor» olur; giriş sonrası işlenir', async () => {
      const { processor, calls } = controllableProcessor({ requiresSignIn: true });
      let signedIn = false;
      const queue = createProcessingQueue(
        makeDeps(db, processor, clock, { isSignedIn: async () => signedIn }),
      );
      const id = await addInput(db, 'Süt al');

      await queue.run();
      expect(calls).toHaveLength(0);
      expect(queue.getState().blocked).toBe('signed_out');
      expect(await attemptCount(db, id)).toEqual({ attempt_count: 0, status: 'pending' });
      expect(clock.pendingDelays()).toEqual([]);

      signedIn = true;
      const done = queue.run();
      await flush();
      expect(queue.getState().blocked).toBeNull();
      expect(calls).toHaveLength(1);
      calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
      await done;
      expect(await listPendingInputs(db)).toEqual([]);
    });

    it('isSignedIn verilmemişse veya hata verirse oturum yok sayılır', async () => {
      const { processor, calls } = controllableProcessor({ requiresSignIn: true });
      await addInput(db, 'Süt al');
      const q1 = createProcessingQueue(makeDeps(db, processor, clock));
      await q1.run();
      const q2 = createProcessingQueue(
        makeDeps(db, processor, clock, { isSignedIn: () => Promise.reject(new Error('x')) }),
      );
      await q2.run();
      expect(calls).toHaveLength(0);
      expect(q2.getState().blocked).toBe('signed_out');
    });

    it.each(['signed_out', 'forbidden'] as const)(
      'sunucu %s derse deneme sayılmaz, giriş bekler, tekrar zamanlanmaz',
      async (reason) => {
        let calls = 0;
        const processor: NoteProcessor = {
          kind: 'remote',
          requiresNetwork: false,
          requiresSignIn: true,
          timeoutMs: 5000,
          process: () => {
            calls += 1;
            return Promise.reject(new ProcessorAuthError(reason));
          },
        };
        const queue = createProcessingQueue(
          makeDeps(db, processor, clock, { isSignedIn: async () => true }),
        );
        const a = await addInput(db, 'Süt al');
        await addInput(db, 'Rapor yaz');
        await queue.run();

        expect(calls).toBe(1);
        expect(queue.getState().blocked).toBe(reason);
        expect(queue.getState().lastOutcome).toBeNull();
        expect(await attemptCount(db, a)).toEqual({ attempt_count: 0, status: 'pending' });
        expect(await listFailedInputs(db)).toEqual([]);
        expect(clock.pendingDelays()).toEqual([]);
      },
    );
  });

  describe('veri gönderim onayı (BL-13)', () => {
    it('onay yokken çağrılmaz, «onay bekleniyor» olur, deneme sayılmaz; onaydan sonra işlenir', async () => {
      const { processor, calls } = controllableProcessor({ requiresSignIn: true });
      let consented = false;
      const queue = createProcessingQueue(
        makeDeps(db, processor, clock, {
          isSignedIn: async () => true,
          hasConsent: async () => consented,
        }),
      );
      const id = await addInput(db, 'Süt al');

      await queue.run();
      expect(calls).toHaveLength(0);
      expect(queue.getState().blocked).toBe('consent');
      expect(await attemptCount(db, id)).toEqual({ attempt_count: 0, status: 'pending' });
      expect(clock.pendingDelays()).toEqual([]);

      consented = true;
      const done = queue.run();
      await flush();
      expect(queue.getState().blocked).toBeNull();
      expect(calls).toHaveLength(1);
      calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: 'm' }] });
      await done;
      expect(await listPendingInputs(db)).toEqual([]);
    });

    it('oturum yoksa önce giriş istenir; onay kontrolü hata verirse onay yok sayılır', async () => {
      const { processor, calls } = controllableProcessor({ requiresSignIn: true });
      await addInput(db, 'Süt al');
      const signedOut = createProcessingQueue(
        makeDeps(db, processor, clock, {
          isSignedIn: async () => false,
          hasConsent: async () => false,
        }),
      );
      await signedOut.run();
      expect(signedOut.getState().blocked).toBe('signed_out');

      const broken = createProcessingQueue(
        makeDeps(db, processor, clock, {
          isSignedIn: async () => true,
          hasConsent: () => Promise.reject(new Error('okunamadı')),
        }),
      );
      await broken.run();
      expect(broken.getState().blocked).toBe('consent');
      expect(calls).toHaveLength(0);
    });

    it('onay sorulmayan (yerel) işlemci etkilenmez', async () => {
      const { processor, calls } = controllableProcessor();
      const queue = createProcessingQueue(makeDeps(db, processor, clock));
      await addInput(db, 'Süt al');
      const done = queue.run();
      await flush();
      expect(calls).toHaveLength(1);
      expect(queue.getState().blocked).toBeNull();
      calls[0].resolve({ notes: [{ text: 'Süt al', categoryId: null }] });
      await done;
    });
  });

  it('dispose sonrası yeni tur başlamaz, durum bildirilmez, zamanlayıcı iptal edilir', async () => {
    const deps = makeDeps(db, failingProcessor(), clock);
    const queue = createProcessingQueue(deps);
    await addInput(db, 'Süt al');
    await queue.run();
    expect(clock.pendingDelays()).toEqual([2000]);
    const notified = deps.states.length;
    queue.dispose();
    expect(clock.pendingDelays()).toEqual([]);
    await queue.run();
    expect(deps.states.length).toBe(notified);
  });
});
