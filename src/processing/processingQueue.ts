import { listCategories } from '../data/categoryRepository';
import { localDateKey } from '../domain/localDate';
import type { AppDatabase } from '../data/database';
import {
  getNextProcessableInput,
  getNextRetryAt,
  recordFailure,
} from '../data/noteInputRepository';
import { applyProcessingResult } from '../data/processingRepository';
import { listCorrectionExamples } from '../data/noteRepository';
import {
  isTooLongForAi,
  MAX_AUTO_ATTEMPTS,
  retryDelayMs,
  type FailureReason,
  type NoteInput,
} from '../domain/noteInput';
import { ProcessorAuthError, type NoteProcessor, type ProcessorKind } from './processor';
import { validateProcessorOutput } from './validateOutput';

/**
 * İşleme koordinatörü (uygulama katmanı; ADR-014, ADR-015). Bekleyen girişleri kayıt sırasıyla,
 * tek tek işler: kategorileri okur → işlemciyi zaman aşımıyla çağırır → yanıtı doğrular →
 * sonucu tek transaction'da uygular.
 *
 * - Aynı anda yalnız bir çalışma olur; çalışırken gelen `run()` mevcut turdan sonra yeni tur ister.
 * - Hata/zaman aşımı: deneme sayacı artar, artan beklemeyle tekrar denenir; `maxAttempts`'a
 *   ulaşınca giriş «işlenemedi» olur (D-02). Bozuk yanıt doğrudan «işlenemedi» (D-03).
 *   Durum veritabanında tutulur; uygulama kapanıp açılsa da sayaç korunur.
 * - İnternet gerektiren işlemci çevrimdışıyken çağrılmaz; deneme hakkı harcanmaz (D-02).
 * - Zaman aşımından sonra gelen geç yanıt yok sayılır (uygulanmaz).
 * - Kullanıcı verisi loglanmaz.
 */

export type ProcessOutcome =
  | { kind: 'applied'; inputId: string; created: number; inInbox: number; noteIds: string[] }
  | { kind: 'discarded'; inputId: string }
  | {
      kind: 'retrying';
      inputId: string;
      reason: FailureReason;
      attemptCount: number;
      nextAttemptAt: string;
    }
  /** `too_long`: metin sunucu sınırını aşıyor; hiç gönderilmedi. */
  | { kind: 'failed'; inputId: string; reason: FailureReason | 'too_long' }
  /** Oturum yok veya hesap izinsiz: giriş bekliyor, deneme sayılmadı. */
  | { kind: 'blocked'; inputId: string; reason: BlockReason };

/**
 * `signed_out`: giriş yapılmamış/oturum düştü. `forbidden`: hesap izinli listede değil.
 * `consent`: kullanıcı notların AI servisine gönderilmesine henüz onay vermedi (BL-13, D-12).
 * `quota`: hesabın günlük AI kotası doldu (BL-14); sonraki tetiklemelerde yeniden denenir.
 */
export type BlockReason = 'signed_out' | 'forbidden' | 'consent' | 'quota';

export type QueueState = {
  processorKind: ProcessorKind;
  /** Şu an işlenen girişin kimliği. */
  processingId: string | null;
  /** İşlemci internet gerektiriyor ve bağlantı yok; girişler bekliyor. */
  offline: boolean;
  /** İşlemci oturum istiyor ve kullanılamıyor; girişler bekliyor (D-09). */
  blocked: BlockReason | null;
  /** En son tamamlanan işlemin sonucu (ekranda bilgi için). */
  lastOutcome: ProcessOutcome | null;
  /** Veri değiştikçe artar; ekranlar listeleri yeniden okur. */
  version: number;
};

type TimerHandle = ReturnType<typeof setTimeout>;

export type Timers = {
  setTimeout: (callback: () => void, ms: number) => TimerHandle;
  clearTimeout: (handle: TimerHandle) => void;
};

export type ProcessingQueueDeps = {
  db: AppDatabase;
  processor: NoteProcessor;
  now: () => string;
  newId: () => string;
  onChange?: (state: QueueState) => void;
  maxAttempts?: number;
  /** İlk tekrar denemeden önceki bekleme; sonrakiler ikiye katlanır. */
  retryBaseMs?: number;
  /** Bağlantı var mı? Yalnız `processor.requiresNetwork` ise sorulur. */
  isOnline?: () => Promise<boolean>;
  /** Oturum var mı? Yalnız `processor.requiresSignIn` ise sorulur. */
  isSignedIn?: () => Promise<boolean>;
  /**
   * Veri gönderim onayı verildi mi (BL-13)? Verilmişse her turda, oturum kontrolünden sonra sorulur;
   * onay yoksa işlemci çağrılmaz, girişler bekler ve deneme hakkı harcanmaz.
   */
  hasConsent?: () => Promise<boolean>;
  timers?: Timers;
};

export const DEFAULT_RETRY_BASE_MS = 2000;

const defaultTimers: Timers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle),
};

class TimeoutError extends Error {}

/** İşlemciyi çağırır; `timeoutMs` dolarsa TimeoutError ile reddedilir, geç yanıt yok sayılır. */
function callWithTimeout<T>(task: Promise<T>, timeoutMs: number, timers: Timers): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const handle = timers.setTimeout(() => reject(new TimeoutError()), timeoutMs);
    task.then(
      (value) => {
        timers.clearTimeout(handle);
        resolve(value);
      },
      (error: unknown) => {
        timers.clearTimeout(handle);
        reject(error);
      },
    );
  });
}

type Attempt =
  | { kind: 'applied'; created: number; inInbox: number; noteIds: string[] }
  | { kind: 'discarded' }
  | { kind: 'blocked'; reason: BlockReason }
  | { kind: 'error'; reason: FailureReason };

async function attempt(deps: ProcessingQueueDeps, input: NoteInput): Promise<Attempt> {
  const { db, processor, now, newId } = deps;
  const timers = deps.timers ?? defaultTimers;

  let raw: unknown;
  let validIds: Set<string>;
  try {
    const categories = (await listCategories(db)).filter((category) => !category.isInbox);
    validIds = new Set(categories.map((category) => category.id));
    const ids = validIds;
    // Kullanıcının elle düzelttiği son notlar örnek olarak gider (BL-08).
    const examples = (await listCorrectionExamples(db)).filter((example) =>
      ids.has(example.categoryId),
    );
    raw = await callWithTimeout(
      processor.process({
        inputId: input.id,
        rawText: input.rawText,
        categories: categories.map(({ id, name }) => ({ id, name })),
        // Göreli tarihler («yarın») cihazın yerel gününe göre çözülür (ADR-018).
        today: localDateKey(new Date(now())),
        ...(examples.length === 0 ? {} : { examples }),
      }),
      processor.timeoutMs,
      timers,
    );
  } catch (error) {
    if (error instanceof ProcessorAuthError) {
      return { kind: 'blocked', reason: error.reason };
    }
    return { kind: 'error', reason: error instanceof TimeoutError ? 'timeout' : 'error' };
  }

  const validated = validateProcessorOutput(raw, validIds);
  if (!validated.ok) {
    return { kind: 'error', reason: 'malformed' };
  }

  try {
    const result = await applyProcessingResult(db, {
      inputId: input.id,
      notes: validated.notes,
      now: now(),
      newId,
    });
    return result.kind === 'applied'
      ? {
          kind: 'applied',
          created: result.created,
          inInbox: result.inInbox,
          noteIds: result.noteIds,
        }
      : { kind: 'discarded' };
  } catch {
    // Transaction geri alındı; giriş bekleyen olarak duruyor.
    return { kind: 'error', reason: 'error' };
  }
}

/**
 * Tek bir girişi işler ve başarısızlığı kaydeder. Yalnız veritabanı hata kaydını da yazamazsa
 * fırlatır (kuyruk o zaman durur; sıcak döngüye girilmez).
 */
export async function processInput(
  deps: ProcessingQueueDeps,
  input: NoteInput,
): Promise<ProcessOutcome> {
  // Sınırı aşan metin sunucuya gönderilmez (ADR-031); neden saklanmaz, metnin uzunluğundan bellidir.
  const tooLong = isTooLongForAi(input.rawText);
  const result: Attempt = tooLong
    ? { kind: 'error', reason: 'malformed' }
    : await attempt(deps, input);
  if (result.kind === 'applied') {
    return {
      kind: 'applied',
      inputId: input.id,
      created: result.created,
      inInbox: result.inInbox,
      noteIds: result.noteIds,
    };
  }
  if (result.kind === 'discarded') {
    return { kind: 'discarded', inputId: input.id };
  }
  if (result.kind === 'blocked') {
    return { kind: 'blocked', inputId: input.id, reason: result.reason };
  }
  const baseMs = deps.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;
  const recorded = await recordFailure(deps.db, {
    inputId: input.id,
    reason: result.reason,
    now: deps.now(),
    maxAttempts: deps.maxAttempts ?? MAX_AUTO_ATTEMPTS,
    delayMs: (failedAttempts) => retryDelayMs(failedAttempts, baseMs),
  });
  switch (recorded.kind) {
    case 'gone':
      return { kind: 'discarded', inputId: input.id };
    case 'failed':
      return { kind: 'failed', inputId: input.id, reason: tooLong ? 'too_long' : result.reason };
    case 'retry':
      return {
        kind: 'retrying',
        inputId: input.id,
        reason: result.reason,
        attemptCount: recorded.attemptCount,
        nextAttemptAt: recorded.nextAttemptAt,
      };
  }
}

export type ProcessingQueue = {
  /** Bekleyen girişleri işlemeye başlar; zaten çalışıyorsa bir tur daha ister. Tur bitince çözülür. */
  run(): Promise<void>;
  getState(): QueueState;
  /** Zamanlayıcıları iptal eder; bundan sonra durum bildirilmez, yeni tur başlamaz. */
  dispose(): void;
};

export function createProcessingQueue(deps: ProcessingQueueDeps): ProcessingQueue {
  const timers = deps.timers ?? defaultTimers;
  let state: QueueState = {
    processorKind: deps.processor.kind,
    processingId: null,
    offline: false,
    blocked: null,
    lastOutcome: null,
    version: 0,
  };
  let current: Promise<void> | null = null;
  let rerun = false;
  let disposed = false;
  let retryTimer: TimerHandle | null = null;

  function update(patch: Partial<QueueState>) {
    state = { ...state, ...patch };
    if (!disposed) {
      deps.onChange?.(state);
    }
  }

  function clearRetryTimer() {
    if (retryTimer !== null) {
      timers.clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  /** Bekleme süresi dolmamış giriş varsa en yakın zamanda yeni tur kurar. */
  async function scheduleNextRetry() {
    clearRetryTimer();
    const now = deps.now();
    const nextAt = await getNextRetryAt(deps.db, now);
    if (nextAt === null || disposed) {
      return;
    }
    const delay = Math.max(0, Date.parse(nextAt) - Date.parse(now));
    retryTimer = timers.setTimeout(() => {
      retryTimer = null;
      void api.run();
    }, delay);
  }

  /** false: bu turda devam edilmez (çevrimdışı). */
  async function checkNetwork(): Promise<boolean> {
    if (!deps.processor.requiresNetwork) {
      return true;
    }
    let online: boolean;
    try {
      online = deps.isOnline === undefined ? true : await deps.isOnline();
    } catch {
      online = false;
    }
    if (online === state.offline) {
      update({ offline: !online });
    }
    return online;
  }

  /** Veri gönderim onayı (BL-13); onay sorulmuyorsa geçer. false: bu turda devam edilmez. */
  async function checkConsentOnly(): Promise<boolean> {
    let consented: boolean;
    try {
      consented = deps.hasConsent === undefined ? true : await deps.hasConsent();
    } catch {
      consented = false;
    }
    if (!consented) {
      if (state.blocked !== 'consent') {
        update({ blocked: 'consent' });
      }
      return false;
    }
    if (state.blocked !== null) {
      update({ blocked: null });
    }
    return true;
  }

  /** false: bu turda devam edilmez (oturum veya onay yok). */
  async function checkSignIn(): Promise<boolean> {
    if (!deps.processor.requiresSignIn) {
      return deps.hasConsent === undefined ? true : checkConsentOnly();
    }
    let signedIn: boolean;
    try {
      signedIn = deps.isSignedIn === undefined ? false : await deps.isSignedIn();
    } catch {
      signedIn = false;
    }
    if (!signedIn) {
      if (state.blocked !== 'signed_out') {
        update({ blocked: 'signed_out' });
      }
      return false;
    }
    return checkConsentOnly();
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
          if (!(await checkNetwork())) {
            // Bağlantı dönünce dışarıdan `run()` çağrılır; deneme hakkı harcanmaz.
            break;
          }
          if (!(await checkSignIn())) {
            // Giriş yapılınca dışarıdan `run()` çağrılır.
            break;
          }
          let input: NoteInput | null;
          try {
            input = await getNextProcessableInput(deps.db, deps.now());
          } catch {
            // Okuma hatası: bir sonraki tetiklemede tekrar denenir.
            return;
          }
          if (input === null) {
            break;
          }
          update({ processingId: input.id });
          let outcome: ProcessOutcome;
          try {
            outcome = await processInput(deps, input);
          } catch {
            // Hata kaydı bile yazılamadı: aynı girişi hemen tekrar denememek için dur.
            update({ processingId: null });
            return;
          }
          if (outcome.kind === 'blocked') {
            update({ processingId: null, blocked: outcome.reason });
            break;
          }
          update({ processingId: null, lastOutcome: outcome, version: state.version + 1 });
        }
        if (!disposed && !state.offline && state.blocked === null) {
          try {
            await scheduleNextRetry();
          } catch {
            // Zamanlama okunamadı; sonraki tetiklemede yeniden kurulur.
          }
        }
      } while (rerun);
    } finally {
      current = null;
    }
  }

  const api: ProcessingQueue = {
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
      clearRetryTimer();
    },
  };
  return api;
}
