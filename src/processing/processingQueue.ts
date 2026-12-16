import { listCategories } from '../data/categoryRepository';
import type { AppDatabase } from '../data/database';
import { listPendingInputsOldestFirst } from '../data/noteInputRepository';
import { applyProcessingResult } from '../data/processingRepository';
import type { NoteInput } from '../domain/noteInput';
import type { NoteProcessor, ProcessorKind } from './processor';
import { validateProcessorOutput } from './validateOutput';

/**
 * İşleme koordinatörü (uygulama katmanı). Bekleyen girişleri kayıt sırasıyla, tek tek işler:
 * kategorileri okur → işlemciyi çağırır → yanıtı doğrular → sonucu tek transaction'da uygular.
 *
 * - Aynı anda yalnız bir çalışma olur; çalışırken gelen `run()` çağrısı, mevcut tur bitince
 *   yeni bir tur başlatır (işlem sürerken kaydedilen giriş de işlenir; AC-17).
 * - P2 kararı: işlemci hata verirse veya yanıt bozuksa giriş `pending` kalır ve bu oturumda
 *   «işlenemedi» olarak işaretlenir; aynı oturumda tekrar denenmez. Uygulama yeniden açılınca
 *   bir kez daha denenir. Otomatik tekrar deneme, kalıcı «İşlenemedi» durumu ve kart P3'tedir.
 * - Kullanıcı verisi loglanmaz.
 */

export type ProcessOutcome =
  | { kind: 'applied'; inputId: string; created: number; inInbox: number }
  | { kind: 'discarded'; inputId: string }
  | { kind: 'failed'; inputId: string; reason: 'error' | 'malformed' };

export type QueueState = {
  processorKind: ProcessorKind;
  /** Şu an işlenen girişin kimliği. */
  processingId: string | null;
  /** Bu oturumda işlenemeyen (bekleyen kalan) girişler. */
  failedIds: ReadonlySet<string>;
  /** En son tamamlanan işlemin sonucu (ekranda simülasyon bilgisi için). */
  lastOutcome: ProcessOutcome | null;
  /** Veri değiştikçe artar; ekranlar listeleri yeniden okur. */
  version: number;
};

export type ProcessingQueueDeps = {
  db: AppDatabase;
  processor: NoteProcessor;
  now: () => string;
  newId: () => string;
  onChange?: (state: QueueState) => void;
};

/** Tek bir girişi işler. Hata fırlatmaz; sonucu döndürür. */
export async function processInput(
  { db, processor, now, newId }: ProcessingQueueDeps,
  input: NoteInput,
): Promise<ProcessOutcome> {
  let raw: unknown;
  let validIds: Set<string>;
  try {
    const categories = (await listCategories(db)).filter((category) => !category.isInbox);
    validIds = new Set(categories.map((category) => category.id));
    raw = await processor.process({
      inputId: input.id,
      rawText: input.rawText,
      categories: categories.map(({ id, name }) => ({ id, name })),
    });
  } catch {
    return { kind: 'failed', inputId: input.id, reason: 'error' };
  }

  const validated = validateProcessorOutput(raw, validIds);
  if (!validated.ok) {
    return { kind: 'failed', inputId: input.id, reason: 'malformed' };
  }

  try {
    const result = await applyProcessingResult(db, {
      inputId: input.id,
      notes: validated.notes,
      now: now(),
      newId,
    });
    return result.kind === 'applied'
      ? { kind: 'applied', inputId: input.id, created: result.created, inInbox: result.inInbox }
      : { kind: 'discarded', inputId: input.id };
  } catch {
    // Transaction geri alındı; giriş bekleyen olarak duruyor.
    return { kind: 'failed', inputId: input.id, reason: 'error' };
  }
}

export type ProcessingQueue = {
  /** Bekleyen girişleri işlemeye başlar; zaten çalışıyorsa bir tur daha ister. Tur bitince çözülür. */
  run(): Promise<void>;
  getState(): QueueState;
  /** Bundan sonra durum bildirimi yapılmaz (ekran kapanınca). */
  dispose(): void;
};

export function createProcessingQueue(deps: ProcessingQueueDeps): ProcessingQueue {
  let state: QueueState = {
    processorKind: deps.processor.kind,
    processingId: null,
    failedIds: new Set(),
    lastOutcome: null,
    version: 0,
  };
  let current: Promise<void> | null = null;
  let rerun = false;
  let disposed = false;

  function update(patch: Partial<QueueState>) {
    state = { ...state, ...patch };
    if (!disposed) {
      deps.onChange?.(state);
    }
  }

  async function nextInput(): Promise<NoteInput | null> {
    const pending = await listPendingInputsOldestFirst(deps.db);
    return pending.find((input) => !state.failedIds.has(input.id)) ?? null;
  }

  // `current`, son `rerun` kontrolünün hemen ardından (araya await girmeden) aynı fonksiyonun
  // finally bloğunda temizlenir; böylece tam bitiş anında gelen bir `run()` kaybolmaz.
  async function loop() {
    try {
      do {
        rerun = false;
        for (;;) {
          if (disposed) {
            return;
          }
          let input: NoteInput | null;
          try {
            input = await nextInput();
          } catch {
            // Okuma hatası: bir sonraki tetiklemede tekrar denenir.
            return;
          }
          if (input === null) {
            break;
          }
          update({ processingId: input.id });
          const outcome = await processInput(deps, input);
          const failedIds =
            outcome.kind === 'failed' ? new Set([...state.failedIds, input.id]) : state.failedIds;
          update({
            processingId: null,
            failedIds,
            lastOutcome: outcome,
            version: state.version + 1,
          });
        }
      } while (rerun);
    } finally {
      current = null;
    }
  }

  return {
    run() {
      if (disposed) {
        return Promise.resolve();
      }
      if (current !== null) {
        rerun = true;
        return current;
      }
      current = loop();
      return current;
    },
    getState: () => state,
    dispose() {
      disposed = true;
    },
  };
}
