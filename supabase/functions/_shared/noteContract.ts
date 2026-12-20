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
  /**
   * Cihazın bugünkü yerel tarihi, `YYYY-MM-DD` (ADR-018). «Yarın», «cuma» gibi ifadeler buna göre
   * tarihe çevrilir. Eski istemciler göndermez; o zaman tarih çıkarılmaz.
   */
  today?: string;
  /**
   * Kullanıcının elle düzelttiği son notlar (BL-08): «bu metni kullanıcı bu kategoriye koydu».
   * Benzer notlar için örnektir; model eğitilmez. Eski istemciler göndermez.
   */
  examples?: readonly CorrectionExample[];
};

/** Kullanıcının bir notu elle taşıdığı kategori (BL-08). `categoryId` istekteki kategorilerden biri. */
export type CorrectionExample = {
  text: string;
  categoryId: string;
};

/** Not türü: bilgi notu ya da yapılacak iş (BL-03). */
export type NoteKind = 'note' | 'task';

/**
 * Doğrulanmış tek not. `categoryId === null` → Gelen Kutusu.
 * `kind` ve `dueDate` eski sunucu yanıtlarında yoktur; o zaman `note` ve `null` sayılır.
 */
export type ValidatedNote = {
  text: string;
  categoryId: string | null;
  kind: NoteKind;
  /** `YYYY-MM-DD`, geçerli bir takvim günü; yoksa `null`. */
  dueDate: string | null;
  /**
   * Not Gelen Kutusu'na giderse AI'ın önerdiği yeni kategori adı (BL-07); yoksa `null`.
   * Yalnız öneridir: kategoriyi kullanıcı onaylarsa uygulama oluşturur.
   */
  suggestedCategory: string | null;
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
  maxExamples: 10,
  maxExampleTextLength: 300,
} as const;

/** Önerilen kategori adının en fazla uzunluğu (BL-07). */
export const MAX_SUGGESTED_CATEGORY_LENGTH = 40;

/** Öneri adı kabul edilebilir mi: kırpılmış, boş değil, tek satır, kısa. Değilse `null`. */
export function cleanSuggestedCategory(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const name = value.trim();
  if (name.length === 0 || name.length > MAX_SUGGESTED_CATEGORY_LENGTH || /[\r\n\t]/.test(name)) {
    return null;
  }
  return name;
}

/** `YYYY-MM-DD` biçiminde, gerçek bir takvim günü mü? (2026-02-30 geçersiz.) */
export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    y >= 2000 &&
    y <= 2100 &&
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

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
 * - `kind` yalnız tam olarak `"task"` ise görev; başka her değer veya yokluğu → `note`.
 * - `dueDate` geçerli bir `YYYY-MM-DD` takvim günü değilse → `null`. Geçersiz tür/tarih notu
 *   düşürmez; yalnız o alan boş kalır.
 * - `suggestedCategory` yalnız not Gelen Kutusu'na gidiyorsa ve kısa, tek satırlık bir adsa
 *   tutulur; aksi halde `null`. Öneri hiçbir zaman kendiliğinden kategori oluşturmaz.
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
    const kind: NoteKind = item.kind === 'task' ? 'task' : 'note';
    const dueDate = isValidDateKey(item.dueDate) ? item.dueDate : null;
    const suggestedCategory =
      categoryId === null ? cleanSuggestedCategory(item.suggestedCategory) : null;
    notes.push({ text, categoryId, kind, dueDate, suggestedCategory });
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
  const { inputId, rawText, categories, today, examples } = body;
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
  if (today !== undefined && !isValidDateKey(today)) {
    return { ok: false, error: 'invalid_today' };
  }
  const cleanedExamples: CorrectionExample[] = [];
  if (examples !== undefined) {
    if (!Array.isArray(examples) || examples.length > REQUEST_LIMITS.maxExamples) {
      return { ok: false, error: 'invalid_examples' };
    }
    const categoryIds = new Set(cleaned.map((category) => category.id));
    for (const example of examples) {
      if (
        !isRecord(example) ||
        typeof example.text !== 'string' ||
        example.text.trim().length === 0 ||
        example.text.length > REQUEST_LIMITS.maxExampleTextLength ||
        typeof example.categoryId !== 'string'
      ) {
        return { ok: false, error: 'invalid_examples' };
      }
      // Bu arada silinmiş kategoriye ait örnek sessizce atlanır.
      if (categoryIds.has(example.categoryId)) {
        cleanedExamples.push({ text: example.text, categoryId: example.categoryId });
      }
    }
  }
  return {
    ok: true,
    request: {
      inputId,
      rawText,
      categories: cleaned,
      ...(today === undefined ? {} : { today }),
      ...(cleanedExamples.length === 0 ? {} : { examples: cleanedExamples }),
    },
  };
}
