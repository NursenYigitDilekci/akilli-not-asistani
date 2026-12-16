import { MAX_NOTES_PER_INPUT, type ValidatedNote, type ValidatedOutput } from './processor';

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
