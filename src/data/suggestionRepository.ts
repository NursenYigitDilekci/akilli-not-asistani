import { validateCategoryName } from '../domain/categoryName';
import { nextColorIndex } from './categoryRepository';
import type { AppDatabase, SqlExecutor } from './database';
import { INBOX_CATEGORY_ID } from './schema';

/**
 * AI kategori önerileri (BL-07). AI yeni kategori oluşturmaz; Gelen Kutusu'ndaki notlar için bir ad
 * önerir. Aynı ada (D-06 karşılaştırması) sahip öneriler tek grupta toplanır; kullanıcı onaylarsa
 * kategori oluşturulur (varsa mevcut olan kullanılır) ve gruptaki notlar oraya taşınır.
 */
export type CategorySuggestion = {
  /** Gösterilecek ad: gruptaki en yeni notun önerisi. */
  name: string;
  /** D-06 karşılaştırma anahtarı. */
  key: string;
  /** Öneriyi taşıyan Gelen Kutusu notları, en yeni önce. */
  noteIds: string[];
  /** Bu adda kategori zaten varsa kimliği: o zaman «oluştur» değil «taşı» denir. */
  existingCategoryId: string | null;
};

type SuggestionRow = { id: string; suggested_category: string };

/** Gelen Kutusu'ndaki önerileri gruplar; en çok notu olan önce. Gelen Kutusu adı önerilmez. */
export async function listCategorySuggestions(db: SqlExecutor): Promise<CategorySuggestion[]> {
  const rows = await db.getAll<SuggestionRow>(
    `SELECT id, suggested_category FROM notes
     WHERE category_id = ? AND suggested_category IS NOT NULL
     ORDER BY updated_at DESC, id DESC`,
    [INBOX_CATEGORY_ID],
  );
  const categories = await db.getAll<{ id: string; name_key: string; is_inbox: number }>(
    'SELECT id, name_key, is_inbox FROM categories',
  );
  const byKey = new Map(categories.map((row) => [row.name_key, row]));

  const groups = new Map<string, CategorySuggestion>();
  for (const row of rows) {
    const validated = validateCategoryName(row.suggested_category);
    if (!validated.ok) {
      continue;
    }
    const existing = byKey.get(validated.key);
    if (existing?.is_inbox === 1) {
      continue;
    }
    const group = groups.get(validated.key);
    if (group === undefined) {
      groups.set(validated.key, {
        name: validated.name,
        key: validated.key,
        noteIds: [row.id],
        existingCategoryId: existing?.id ?? null,
      });
    } else {
      group.noteIds.push(row.id);
    }
  }
  return [...groups.values()].sort((a, b) => b.noteIds.length - a.noteIds.length);
}

export type AcceptSuggestionParams = {
  name: string;
  /** Kullanıcının gördüğü notlar; bu arada Gelen Kutusu'ndan çıkan not taşınmaz. */
  noteIds: readonly string[];
  /** Yeni kategori gerekirse kimliği. */
  newCategoryId: string;
  now: string;
};

export type AcceptSuggestionResult =
  | { ok: true; categoryId: string; categoryName: string; created: boolean; moved: number }
  | { ok: false; error: 'empty' | 'inbox' };

/**
 * Öneriyi kabul eder (tek transaction): bu adda kategori yoksa oluşturur, varsa onu kullanır;
 * notları taşır. Taşıma bir kullanıcı düzeltmesidir (BL-08); öneri silinir.
 */
export async function acceptCategorySuggestion(
  db: AppDatabase,
  { name, noteIds, newCategoryId, now }: AcceptSuggestionParams,
): Promise<AcceptSuggestionResult> {
  const validated = validateCategoryName(name);
  if (!validated.ok) {
    return { ok: false, error: 'empty' };
  }
  return db.transaction(async (tx) => {
    const existing = await tx.getFirst<{ id: string; name: string; is_inbox: number }>(
      'SELECT id, name, is_inbox FROM categories WHERE name_key = ?',
      [validated.key],
    );
    if (existing?.is_inbox === 1) {
      return { ok: false, error: 'inbox' } as const;
    }
    let categoryId: string;
    let categoryName: string;
    let created = false;
    if (existing === null) {
      await tx.run(
        'INSERT INTO categories (id, name, name_key, is_inbox, created_at, color_index) VALUES (?, ?, ?, 0, ?, ?)',
        [newCategoryId, validated.name, validated.key, now, await nextColorIndex(tx)],
      );
      categoryId = newCategoryId;
      categoryName = validated.name;
      created = true;
    } else {
      categoryId = existing.id;
      categoryName = existing.name;
    }

    let moved = 0;
    for (const id of noteIds) {
      const result = await tx.run(
        `UPDATE notes
         SET category_id = ?, updated_at = ?, category_corrected_at = ?, suggested_category = NULL
         WHERE id = ? AND category_id = ?`,
        [categoryId, now, now, id, INBOX_CATEGORY_ID],
      );
      moved += result.changes;
    }
    return { ok: true, categoryId, categoryName, created, moved } as const;
  });
}

/** Öneriyi yok sayar: notlar Gelen Kutusu'nda kalır, öneri bir daha gösterilmez. */
export async function dismissCategorySuggestion(
  db: AppDatabase,
  noteIds: readonly string[],
): Promise<void> {
  await db.transaction(async (tx) => {
    for (const id of noteIds) {
      await tx.run('UPDATE notes SET suggested_category = NULL WHERE id = ? AND category_id = ?', [
        id,
        INBOX_CATEGORY_ID,
      ]);
    }
  });
}
