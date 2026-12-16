/**
 * Not işleme sözleşmesi — mobil uygulama ve backend'in ORTAK kaynağı (ADR-014, ADR-016).
 *
 * Bu dosya bilerek hiçbir şey import etmez: hem uygulamada (Metro/Jest) hem Supabase Edge
 * Function'da (Deno) aynen çalışır. Uygulama `src/processing/` altından buraya yönlenir.
 */

/** İşlemciye gönderilen kategori. Gelen Kutusu gönderilmez; belirsiz not `null` ile döner. */
export type ProcessorCategory = {
  id: string;
  name: string;
};

export type ProcessRequest = {
  inputId: string;
  rawText: string;
  categories: readonly ProcessorCategory[];
};

/** Doğrulanmış tek not. `categoryId === null` → Gelen Kutusu. */
export type ValidatedNote = {
  text: string;
  categoryId: string | null;
};

export type ValidatedOutput =
  | { ok: true; notes: ValidatedNote[] }
  | { ok: false; error: 'malformed' };

/** Bir yanıttan kabul edilen en fazla not sayısı; fazlası bozuk yanıt sayılır. */
export const MAX_NOTES_PER_INPUT = 20;

/** İstek sınırları (backend kötüye kullanım ve maliyet koruması). */
export const REQUEST_LIMITS = {
  maxRawTextLength: 4000,
  maxCategories: 50,
  maxIdLength: 100,
  maxCategoryNameLength: 100,
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * İşlemci yanıtını doğrular (PRD D-03, AC-05, AC-24; ADR-010).
 *
 * - Yapı `{ notes: [...] }` değilse, dizi boşsa ya da `MAX_NOTES_PER_INPUT`'tan uzunsa → bozuk.
 * - Metni string olmayan veya kırpınca boş kalan öğeler atılır; hiç not kalmazsa → bozuk.
 * - Kategori kimliği string değilse, `null` ise veya geçerli kimlikler arasında değilse → `null`
 *   (Gelen Kutusu). Yeni kategori asla oluşturulmaz.
 *
 * Yanıttaki diğer alanlar yok sayılır; yanıt hiçbir zaman komut olarak işletilmez.
 */
export function validateProcessorOutput(
  raw: unknown,
  validCategoryIds: ReadonlySet<string>,
): ValidatedOutput {
  if (!isRecord(raw) || !Array.isArray(raw.notes)) {
    return { ok: false, error: 'malformed' };
  }
  const items: unknown[] = raw.notes;
  if (items.length === 0 || items.length > MAX_NOTES_PER_INPUT) {
    return { ok: false, error: 'malformed' };
  }

  const notes: ValidatedNote[] = [];
  for (const item of items) {
    if (!isRecord(item) || typeof item.text !== 'string') {
      continue;
    }
    const text = item.text.trim();
    if (text.length === 0) {
      continue;
    }
    const categoryId =
      typeof item.categoryId === 'string' && validCategoryIds.has(item.categoryId)
        ? item.categoryId
        : null;
    notes.push({ text, categoryId });
  }

  return notes.length === 0 ? { ok: false, error: 'malformed' } : { ok: true, notes };
}

export type RequestValidation =
  | { ok: true; request: ProcessRequest }
  | { ok: false; error: string };

/**
 * Backend'e gelen isteği doğrular. Yalnız gerekli alanlar alınır; fazladan alanlar atılır
 * (en az veri ilkesi). Hata mesajları kullanıcı metni içermez.
 */
export function validateProcessRequest(body: unknown): RequestValidation {
  if (!isRecord(body)) {
    return { ok: false, error: 'body_not_object' };
  }
  const { inputId, rawText, categories } = body;
  if (
    typeof inputId !== 'string' ||
    inputId.length === 0 ||
    inputId.length > REQUEST_LIMITS.maxIdLength
  ) {
    return { ok: false, error: 'invalid_input_id' };
  }
  if (
    typeof rawText !== 'string' ||
    rawText.trim().length === 0 ||
    rawText.length > REQUEST_LIMITS.maxRawTextLength
  ) {
    return { ok: false, error: 'invalid_raw_text' };
  }
  if (!Array.isArray(categories) || categories.length > REQUEST_LIMITS.maxCategories) {
    return { ok: false, error: 'invalid_categories' };
  }
  const cleaned: ProcessorCategory[] = [];
  for (const category of categories) {
    if (
      !isRecord(category) ||
      typeof category.id !== 'string' ||
      category.id.length === 0 ||
      category.id.length > REQUEST_LIMITS.maxIdLength ||
      typeof category.name !== 'string' ||
      category.name.trim().length === 0 ||
      category.name.length > REQUEST_LIMITS.maxCategoryNameLength
    ) {
      return { ok: false, error: 'invalid_category' };
    }
    cleaned.push({ id: category.id, name: category.name });
  }
  return { ok: true, request: { inputId, rawText, categories: cleaned } };
}
