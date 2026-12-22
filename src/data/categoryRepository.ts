import type { Category, CategoryResult } from '../domain/category';
import { pickColorIndex } from '../domain/categoryColorIndex';
import { validateCategoryName } from '../domain/categoryName';
import type { AppDatabase, SqlExecutor } from './database';
import { INBOX_CATEGORY_ID } from './schema';

type CategoryRow = {
  id: string;
  name: string;
  is_inbox: number;
  note_count: number;
  color_index: number;
};

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    isInbox: row.is_inbox === 1,
    noteCount: row.note_count,
    colorIndex: row.color_index,
  };
}

/** Kategoriler: Gelen Kutusu önce, diğerleri oluşturulma sırasına göre; not sayılarıyla. */
export async function listCategories(db: SqlExecutor): Promise<Category[]> {
  const rows = await db.getAll<CategoryRow>(
    `SELECT c.id, c.name, c.is_inbox, c.color_index, COUNT(n.id) AS note_count
     FROM categories c
     LEFT JOIN notes n ON n.category_id = c.id
     GROUP BY c.id
     ORDER BY c.is_inbox DESC, c.created_at ASC, c.id ASC`,
  );
  return rows.map(toCategory);
}

/** Tek kategori (not sayısıyla); yoksa null. */
export async function getCategory(db: SqlExecutor, id: string): Promise<Category | null> {
  const row = await db.getFirst<CategoryRow>(
    `SELECT c.id, c.name, c.is_inbox, c.color_index, COUNT(n.id) AS note_count
     FROM categories c
     LEFT JOIN notes n ON n.category_id = c.id
     WHERE c.id = ?
     GROUP BY c.id`,
    [id],
  );
  return row === null ? null : toCategory(row);
}

/** Yeni kategoriye verilecek renk; ekleme ile aynı transaction'da çağrılır. */
export async function nextColorIndex(tx: SqlExecutor): Promise<number> {
  const rows = await tx.getAll<{ color_index: number }>(
    'SELECT color_index FROM categories WHERE is_inbox = 0',
  );
  return pickColorIndex(rows.map((row) => row.color_index));
}

async function findIsInbox(tx: SqlExecutor, id: string): Promise<boolean | null> {
  const row = await tx.getFirst<{ is_inbox: number }>(
    'SELECT is_inbox FROM categories WHERE id = ?',
    [id],
  );
  return row === null ? null : row.is_inbox === 1;
}

async function isNameTaken(tx: SqlExecutor, key: string, exceptId: string | null): Promise<boolean> {
  const row = await tx.getFirst<{ id: string }>(
    'SELECT id FROM categories WHERE name_key = ? AND id IS NOT ?',
    [key, exceptId],
  );
  return row !== null;
}

export type CreateCategoryParams = { id: string; name: string; createdAt: string };

/** Yeni kategori (AC-10). Boş ve mükerrer ad reddedilir (AC-12, D-06). */
export async function createCategory(
  db: AppDatabase,
  { id, name, createdAt }: CreateCategoryParams,
): Promise<CategoryResult<{ id: string; name: string }>> {
  const validated = validateCategoryName(name);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  return db.transaction(async (tx) => {
    if (await isNameTaken(tx, validated.key, null)) {
      return { ok: false, error: 'duplicate' } as const;
    }
    await tx.run(
      'INSERT INTO categories (id, name, name_key, is_inbox, created_at, color_index) VALUES (?, ?, ?, 0, ?, ?)',
      [id, validated.name, validated.key, createdAt, await nextColorIndex(tx)],
    );
    return { ok: true, value: { id, name: validated.name } } as const;
  });
}

/**
 * Kategoriyi yeniden adlandırır; bağlı notlar değişmez (AC-10).
 * Aynı kategorinin yalnız harf büyüklüğünü değiştirmek («market» → «Market») serbesttir.
 */
export async function renameCategory(
  db: AppDatabase,
  id: string,
  newName: string,
): Promise<CategoryResult<{ name: string }>> {
  const validated = validateCategoryName(newName);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  return db.transaction(async (tx) => {
    const isInbox = await findIsInbox(tx, id);
    if (isInbox === null) {
      return { ok: false, error: 'not_found' } as const;
    }
    if (isInbox) {
      return { ok: false, error: 'inbox' } as const;
    }
    if (await isNameTaken(tx, validated.key, id)) {
      return { ok: false, error: 'duplicate' } as const;
    }
    await tx.run('UPDATE categories SET name = ?, name_key = ? WHERE id = ?', [
      validated.name,
      validated.key,
      id,
    ]);
    return { ok: true, value: { name: validated.name } } as const;
  });
}

/**
 * Kategoriyi siler; içindeki notlar aynı transaction'da Gelen Kutusu'na taşınır (AC-11).
 * Notların `updated_at` değeri değişmez: toplu taşıma «son notlar» sırasını bozmasın.
 */
export async function deleteCategory(
  db: AppDatabase,
  id: string,
): Promise<CategoryResult<{ movedNotes: number }>> {
  return db.transaction(async (tx) => {
    const isInbox = await findIsInbox(tx, id);
    if (isInbox === null) {
      return { ok: false, error: 'not_found' } as const;
    }
    if (isInbox) {
      return { ok: false, error: 'inbox' } as const;
    }
    const moved = await tx.run('UPDATE notes SET category_id = ? WHERE category_id = ?', [
      INBOX_CATEGORY_ID,
      id,
    ]);
    await tx.run('DELETE FROM categories WHERE id = ?', [id]);
    return { ok: true, value: { movedNotes: moved.changes } } as const;
  });
}
