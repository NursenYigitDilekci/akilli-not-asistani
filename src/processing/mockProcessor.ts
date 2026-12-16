import { categoryNameKey, toTurkishLowerCase } from '../domain/categoryName';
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
 *    - Girişin herhangi bir yerinde `#bozuk` → yapısı bozuk yanıt döner (işlenemedi yolu).
 * 4. Gecikme: yanıt varsayılan olarak ~2 sn bekletilir; «işleniyor» durumu görülebilsin (T17).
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

/** Gecikmesiz, saf mock sonucu. Testler ve `createMockProcessor` kullanır. */
export function mockProcess({ rawText, categories }: ProcessRequest): unknown {
  if (toTurkishLowerCase(rawText).includes(MOCK_MALFORMED_MARKER)) {
    return { notes: 'bozuk yanıt simülasyonu' };
  }
  return {
    notes: splitIntoParts(rawText).map((part) => ({
      text: capitalizeFirst(part),
      categoryId: toTurkishLowerCase(part).includes(MOCK_UNKNOWN_MARKER)
        ? MOCK_UNKNOWN_CATEGORY_ID
        : guessCategoryId(part, categories),
    })),
  };
}

export type MockProcessorOptions = {
  delayMs?: number;
};

export function createMockProcessor({
  delayMs = MOCK_DEFAULT_DELAY_MS,
}: MockProcessorOptions = {}): NoteProcessor {
  return {
    kind: 'mock',
    async process(request) {
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      return mockProcess(request);
    },
  };
}
