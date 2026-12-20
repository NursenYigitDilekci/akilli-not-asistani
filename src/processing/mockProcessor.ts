import { categoryNameKey, toTurkishLowerCase } from '../domain/categoryName';
import { addDays } from '../domain/localDate';
import type { NoteProcessor, ProcessorCategory, ProcessRequest } from './processor';

/**
 * Deterministik, kural tabanlı MOCK işlemci (P2). Gerçek AI DEĞİLDİR ve öyle sunulmaz.
 * Amacı, gerçek sağlayıcı gelmeden işleme akışını, doğrulamayı ve Gelen Kutusu davranışını
 * cihazda ve testlerde denemektir. Hiçbir veriyi cihaz dışına göndermez.
 *
 * Kurallar (ADR-014):
 * 1. Bölme: `,` `;` satır sonu ve cümle sonu (`.` `!` `?` ardından boşluk/son) ayırıcıdır.
 *    «ve» bağlacından bölünmez: «Süt ve ekmek al» → 1 not (D-05).
 *    Bilinen sınır: «Süt, ekmek ve yumurta al» virgülden bölünür (2 not). Mock AI değildir.
 * 2. Kategori: küçük bir anahtar kelime sözlüğü Market/İş/Ev adlarını önerir; ad, kullanıcının
 *    kategorileriyle D-06 kuralına göre eşleştirilir. Tam olarak bir kategori eşleşirse o kimlik,
 *    hiç eşleşme yoksa / birden çok eşleşme varsa / kullanıcıda o kategori yoksa `null` (Gelen Kutusu).
 * 3. Test işaretleri (yalnız geliştirme denemesi için):
 *    - Bir parçada `#bilinmeyen` → o not için var olmayan bir kategori kimliği döner (T05, AC-24).
 *    - Girişin herhangi bir yerinde `#bozuk` → yapısı bozuk yanıt döner (doğrudan işlenemedi).
 *    - `#hata` → her denemede servis hatası (otomatik denemeler tükenir, T06).
 *    - `#yavas` → yanıt zaman aşımından geç gelir (timeout simülasyonu, T06).
 * 4. Tür ve tarih (ADR-018): parçanın son kelimesi küçük bir emir listesindeyse («al», «yaz»,
 *    «ara»…) görev, değilse not. «bugün» / «yarın» kelimesi varsa ve istekte `today` geldiyse o gün
 *    tarih olur; başka tarih ifadesi tanınmaz (gerçek AI «cuma» gibi ifadeleri de çözer).
 * 5. Gecikme: yanıt varsayılan olarak ~2 sn bekletilir; «işleniyor» durumu görülebilsin (T17).
 *    Zaman aşımı 8 sn. Mock internet gerektirmez (çevrimdışı da çalışır).
 */

type KeywordRule = {
  /** Kullanıcının kategorileri içinde aranacak ad. */
  categoryName: string;
  /** Kelimenin tamamı eşleşmeli (kısa kelimeler; «ev» → «evrak» eşleşmesin). */
  words: readonly string[];
  /** Kelime bu kökle başlamalı («çamaşır» → «çamaşırları»). */
  stems: readonly string[];
};

const KEYWORD_RULES: readonly KeywordRule[] = [
  {
    categoryName: 'Market',
    words: ['süt', 'sütü'],
    stems: ['ekmek', 'ekmeğ', 'yumurta', 'peynir', 'market', 'alışveriş', 'meyve', 'sebze'],
  },
  {
    categoryName: 'İş',
    words: ['iş', 'işe', 'işi', 'işte'],
    stems: ['mail', 'toplantı', 'rapor', 'sunum', 'müşteri', 'proje'],
  },
  {
    categoryName: 'Ev',
    words: ['ev', 'eve', 'evde', 'evi', 'evin'],
    stems: ['çamaşır', 'bulaşık', 'temiz', 'süpür'],
  },
];

export const MOCK_UNKNOWN_MARKER = '#bilinmeyen';
export const MOCK_MALFORMED_MARKER = '#bozuk';
/** `#bilinmeyen` işaretli nota verilen, hiçbir kategoriye ait olmayan kimlik. */
export const MOCK_UNKNOWN_CATEGORY_ID = 'mock-bilinmeyen-kategori';
export const MOCK_DEFAULT_DELAY_MS = 2000;

const SEPARATOR = /[,;\n]+|[.!?]+(?=\s|$)/;

/** Ham metni bağımsız parçalara ayırır (kural 1). Parça çıkmazsa tüm metin tek parçadır. */
export function splitIntoParts(rawText: string): string[] {
  const parts = rawText
    .split(SEPARATOR)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return parts.length > 0 ? parts : [rawText.trim()];
}

function capitalizeFirst(text: string): string {
  const first = text.charAt(0);
  const upper = first === 'i' ? 'İ' : first === 'ı' ? 'I' : first.toUpperCase();
  return upper + text.slice(1);
}

function words(text: string): string[] {
  return toTurkishLowerCase(text)
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 0);
}

function ruleMatches(rule: KeywordRule, textWords: readonly string[]): boolean {
  return textWords.some(
    (word) => rule.words.includes(word) || rule.stems.some((stem) => word.startsWith(stem)),
  );
}

/** Bir parçanın kategori kimliğini bulur (kural 2). */
export function guessCategoryId(
  part: string,
  categories: readonly ProcessorCategory[],
): string | null {
  const textWords = words(part);
  const matchedNames = KEYWORD_RULES.filter((rule) => ruleMatches(rule, textWords)).map(
    (rule) => rule.categoryName,
  );
  if (matchedNames.length !== 1) {
    return null;
  }
  const key = categoryNameKey(matchedNames[0]);
  return categories.find((category) => categoryNameKey(category.name) === key)?.id ?? null;
}

const TASK_VERBS = new Set([
  'al', 'at', 'ara', 'yap', 'yaz', 'kurut', 'gönder', 'öde', 'ver', 'getir', 'bitir',
  'hazırla', 'temizle', 'yıka', 'iste', 'sor', 'söyle', 'git', 'bak', 'oku', 'süpür',
]);
const MARKER_WORDS = new Set(['bilinmeyen', 'bozuk', 'hata', 'yavas']);

/** Son kelime emir mi? (kural 4) */
export function guessKind(part: string): 'note' | 'task' {
  const textWords = words(part).filter((word) => !MARKER_WORDS.has(word));
  const last = textWords[textWords.length - 1];
  return last !== undefined && TASK_VERBS.has(last) ? 'task' : 'note';
}

/** «bugün» / «yarın» → tarih (kural 4). */
export function guessDueDate(part: string, today: string | undefined): string | null {
  if (today === undefined) {
    return null;
  }
  const textWords = words(part);
  if (textWords.includes('bugün')) {
    return today;
  }
  if (textWords.includes('yarın')) {
    return addDays(today, 1);
  }
  return null;
}

/** Gecikmesiz, saf mock sonucu. Testler ve `createMockProcessor` kullanır. */
/**
 * Düzeltme örneği (BL-08): kullanıcı aynı metni daha önce elle bir kategoriye taşıdıysa o kategori.
 * Karşılaştırma harf büyüklüğü ve baş/son boşluktan bağımsızdır; benzerlik aranmaz.
 */
export function exampleCategoryId(
  part: string,
  examples: ProcessRequest['examples'],
): string | null {
  const key = categoryNameKey(part);
  return examples?.find((example) => categoryNameKey(example.text) === key)?.categoryId ?? null;
}

export function mockProcess({ rawText, categories, today, examples }: ProcessRequest): unknown {
  if (toTurkishLowerCase(rawText).includes(MOCK_MALFORMED_MARKER)) {
    return { notes: 'bozuk yanıt simülasyonu' };
  }
  return {
    notes: splitIntoParts(rawText).map((part) => ({
      text: capitalizeFirst(part),
      categoryId: toTurkishLowerCase(part).includes(MOCK_UNKNOWN_MARKER)
        ? MOCK_UNKNOWN_CATEGORY_ID
        : (exampleCategoryId(part, examples) ?? guessCategoryId(part, categories)),
      kind: guessKind(part),
      dueDate: guessDueDate(part, today),
    })),
  };
}

export const MOCK_ERROR_MARKER = '#hata';
export const MOCK_SLOW_MARKER = '#yavas';
export const MOCK_TIMEOUT_MS = 8000;

export type MockProcessorOptions = {
  delayMs?: number;
  timeoutMs?: number;
};

function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

export function createMockProcessor({
  delayMs = MOCK_DEFAULT_DELAY_MS,
  timeoutMs = MOCK_TIMEOUT_MS,
}: MockProcessorOptions = {}): NoteProcessor {
  return {
    kind: 'mock',
    requiresNetwork: false,
    requiresSignIn: false,
    timeoutMs,
    async process(request) {
      const text = toTurkishLowerCase(request.rawText);
      // Yavaş yanıt: zaman aşımı süresini aşar (geç gelen yanıt kuyrukta yok sayılır).
      await sleep(text.includes(MOCK_SLOW_MARKER) ? timeoutMs + 1000 : delayMs);
      if (text.includes(MOCK_ERROR_MARKER)) {
        throw new Error('Mock servis hatası simülasyonu');
      }
      return mockProcess(request);
    },
  };
}
