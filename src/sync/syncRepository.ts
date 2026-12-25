import type { AppDatabase, SqlExecutor } from '../data/database';
import { INBOX_CATEGORY_ID } from '../data/schema';
import { nextColorIndex } from '../data/categoryRepository';
import { categoryNameKey } from '../domain/categoryName';
import type { CategoryData, NoteData, SyncEntity, SyncRecord } from './syncTypes';

/**
 * Eşitlemenin yerel tarafı (BL-11, ADR-021): durum, giden kutusu (outbox), silinenler (tombstone)
 * ve sunucudan gelen kayıtların tek transaction'da uygulanması. Ağ yoktur; saf veritabanı işidir.
 */

export const SYNC_KEYS = {
  enabled: 'enabled',
  boundUser: 'bound_user',
  cursor: 'cursor',
  lastSyncAt: 'last_sync_at',
  lastError: 'last_error',
  applying: 'applying',
} as const;

const ALIAS_PREFIX = 'alias:';

export async function getSyncValue(db: SqlExecutor, key: string): Promise<string | null> {
  const row = await db.getFirst<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', [
    key,
  ]);
  return row?.value ?? null;
}

export async function setSyncValue(
  db: SqlExecutor,
  key: string,
  value: string | null,
): Promise<void> {
  if (value === null) {
    await db.run('DELETE FROM sync_state WHERE key = ?', [key]);
    return;
  }
  await db.run(
    'INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

async function enqueue(tx: SqlExecutor, entity: SyncEntity, id: string): Promise<void> {
  await tx.run(
    `INSERT INTO sync_outbox (entity, row_id, seq)
     VALUES (?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM sync_outbox))
     ON CONFLICT (entity, row_id) DO UPDATE SET seq = excluded.seq`,
    [entity, id],
  );
}

async function addTombstone(
  tx: SqlExecutor,
  entity: SyncEntity,
  id: string,
  deletedAt: string,
): Promise<void> {
  await tx.run(
    'INSERT OR REPLACE INTO sync_tombstones (entity, row_id, deleted_at) VALUES (?, ?, ?)',
    [entity, id, deletedAt],
  );
}

async function hasTombstone(tx: SqlExecutor, entity: SyncEntity, id: string): Promise<boolean> {
  const row = await tx.getFirst<{ n: number }>(
    'SELECT 1 AS n FROM sync_tombstones WHERE entity = ? AND row_id = ?',
    [entity, id],
  );
  return row !== null;
}

/** Bekleyen yerel değişiklik sayısı (ekranda «gönderilecek»). */
export async function countOutbox(db: SqlExecutor): Promise<number> {
  const row = await db.getFirst<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox');
  return row?.n ?? 0;
}

/**
 * Hesap bağlanırken (ilk açılış veya hesap değişimi) tüm yerel kayıtları gönderilecek olarak işaretler.
 * Sunucu daha yeni sürümü olan kaydı ezmez («son yazan kazanır»).
 */
export async function enqueueAll(db: AppDatabase): Promise<void> {
  await db.transaction(async (tx) => {
    for (const row of await tx.getAll<{ id: string }>(
      'SELECT id FROM categories WHERE is_inbox = 0',
    )) {
      await enqueue(tx, 'category', row.id);
    }
    for (const row of await tx.getAll<{ id: string }>('SELECT id FROM notes')) {
      await enqueue(tx, 'note', row.id);
    }
    for (const row of await tx.getAll<{ entity: SyncEntity; row_id: string }>(
      'SELECT entity, row_id FROM sync_tombstones',
    )) {
      await enqueue(tx, row.entity, row.row_id);
    }
  });
}

export type OutboxEntry = { entity: SyncEntity; rowId: string; seq: number };

type CategoryRow = {
  name: string;
  created_at: string;
  modified_at: string | null;
  is_inbox: number;
};
type NoteRow = {
  text: string;
  category_id: string;
  created_at: string;
  updated_at: string;
  kind: string;
  due_date: string | null;
  completed_at: string | null;
  suggested_category: string | null;
  category_corrected_at: string | null;
  remind_at: string | null;
  pinned_at: string | null;
  modified_at: string | null;
};

/**
 * Gönderilecek ilk `limit` değişikliği kayda çevirir. Satır yoksa silinme kaydı gider; hiçbiri yoksa
 * (ör. Gelen Kutusu) kayıt üretilmez ama giriş yine onaylanacak listede döner.
 */
export async function readOutboxBatch(
  db: SqlExecutor,
  limit: number,
  now: string,
): Promise<{ entries: OutboxEntry[]; records: SyncRecord[] }> {
  const rows = await db.getAll<{
    entity: SyncEntity;
    row_id: string;
    seq: number;
  }>('SELECT entity, row_id, seq FROM sync_outbox ORDER BY seq LIMIT ?', [limit]);
  const entries: OutboxEntry[] = [];
  const records: SyncRecord[] = [];
  for (const row of rows) {
    entries.push({ entity: row.entity, rowId: row.row_id, seq: row.seq });
    if (row.entity === 'category') {
      if (row.row_id === INBOX_CATEGORY_ID) {
        continue;
      }
      const category = await db.getFirst<CategoryRow>(
        'SELECT name, created_at, modified_at, is_inbox FROM categories WHERE id = ?',
        [row.row_id],
      );
      if (category !== null) {
        if (category.is_inbox === 0) {
          records.push({
            entity: 'category',
            id: row.row_id,
            modifiedAt: category.modified_at ?? now,
            deleted: false,
            data: { name: category.name, createdAt: category.created_at },
          });
        }
        continue;
      }
    } else {
      const note = await db.getFirst<NoteRow>(
        `SELECT text, category_id, created_at, updated_at, kind, due_date, completed_at,
                suggested_category, category_corrected_at, remind_at, pinned_at, modified_at
         FROM notes WHERE id = ?`,
        [row.row_id],
      );
      if (note !== null) {
        records.push({
          entity: 'note',
          id: row.row_id,
          modifiedAt: note.modified_at ?? now,
          deleted: false,
          data: {
            text: note.text,
            categoryId: note.category_id,
            createdAt: note.created_at,
            updatedAt: note.updated_at,
            kind: note.kind === 'task' ? 'task' : 'note',
            dueDate: note.due_date,
            completedAt: note.completed_at,
            suggestedCategory: note.suggested_category,
            categoryCorrectedAt: note.category_corrected_at,
            remindAt: note.remind_at,
            pinnedAt: note.pinned_at,
          },
        });
        continue;
      }
    }
    const tombstone = await db.getFirst<{ deleted_at: string }>(
      'SELECT deleted_at FROM sync_tombstones WHERE entity = ? AND row_id = ?',
      [row.entity, row.row_id],
    );
    if (tombstone !== null) {
      records.push({
        entity: row.entity,
        id: row.row_id,
        modifiedAt: tombstone.deleted_at,
        deleted: true,
        data: null,
      });
    }
  }
  return { entries, records };
}

/**
 * Gönderilen değişiklikleri giden kutusundan siler. Gönderim sırasında aynı kayıt yeniden
 * değiştiyse sırası (`seq`) artmıştır; o giriş kalır ve sonraki turda gider.
 */
export async function ackOutbox(db: AppDatabase, entries: readonly OutboxEntry[]): Promise<void> {
  await db.transaction(async (tx) => {
    for (const entry of entries) {
      await tx.run('DELETE FROM sync_outbox WHERE entity = ? AND row_id = ? AND seq = ?', [
        entry.entity,
        entry.rowId,
        entry.seq,
      ]);
    }
  });
}

export type ApplyStats = { applied: number; skipped: number; merged: number };

/** Kategori birleştirmede kazanan: daha önce oluşturulan (eşitse küçük kimlik). İki cihaz aynı sonuca varır. */
function wins(a: { createdAt: string; id: string }, b: { createdAt: string; id: string }): boolean {
  return a.createdAt < b.createdAt || (a.createdAt === b.createdAt && a.id < b.id);
}

async function resolveAlias(tx: SqlExecutor, categoryId: string): Promise<string | null> {
  let current = categoryId;
  // Zincir kısa tutulur; döngüye karşı en fazla 5 adım.
  for (let i = 0; i < 5; i++) {
    const next = await getSyncValue(tx, `${ALIAS_PREFIX}${current}`);
    if (next === null) {
      return i === 0 ? null : current;
    }
    current = next;
  }
  return current;
}

/** Notu yerelde değiştirip gönderilecek olarak işaretler (birleştirme sonucu; tetikleyiciler susturulmuşken). */
async function moveNotesAndEnqueue(
  tx: SqlExecutor,
  fromCategory: string,
  toCategory: string,
  now: string,
): Promise<void> {
  const notes = await tx.getAll<{ id: string }>('SELECT id FROM notes WHERE category_id = ?', [
    fromCategory,
  ]);
  for (const note of notes) {
    await tx.run('UPDATE notes SET category_id = ?, modified_at = ? WHERE id = ?', [
      toCategory,
      now,
      note.id,
    ]);
    await enqueue(tx, 'note', note.id);
  }
}

/** Yerel kategoriyi birleştirme sonucu siler: notlar kazanana, kategori silinmiş olarak gönderilir. */
async function retireCategory(
  tx: SqlExecutor,
  loserId: string,
  winnerId: string,
  now: string,
): Promise<void> {
  await moveNotesAndEnqueue(tx, loserId, winnerId, now);
  await tx.run('DELETE FROM categories WHERE id = ?', [loserId]);
  await addTombstone(tx, 'category', loserId, now);
  await enqueue(tx, 'category', loserId);
  await setSyncValue(tx, `${ALIAS_PREFIX}${loserId}`, winnerId);
}

async function applyCategory(
  tx: SqlExecutor,
  record: SyncRecord & { entity: 'category' },
  now: string,
  stats: ApplyStats,
): Promise<void> {
  if (record.id === INBOX_CATEGORY_ID || (await hasTombstone(tx, 'category', record.id))) {
    stats.skipped += 1;
    return;
  }
  const local = await tx.getFirst<{
    created_at: string;
    modified_at: string | null;
  }>('SELECT created_at, modified_at FROM categories WHERE id = ? AND is_inbox = 0', [record.id]);

  if (record.deleted) {
    if (local !== null) {
      // Silinen kategorinin notları kaybolmaz: Gelen Kutusu'na taşınır (AC-11 ile aynı kural).
      await tx.run('UPDATE notes SET category_id = ? WHERE category_id = ?', [
        INBOX_CATEGORY_ID,
        record.id,
      ]);
      await tx.run('DELETE FROM categories WHERE id = ?', [record.id]);
    }
    await addTombstone(tx, 'category', record.id, record.modifiedAt);
    await tx.run("DELETE FROM sync_outbox WHERE entity = 'category' AND row_id = ?", [record.id]);
    stats.applied += 1;
    return;
  }

  const data: CategoryData = record.data;
  const key = categoryNameKey(data.name);
  const clash = await tx.getFirst<{ id: string; created_at: string }>(
    'SELECT id, created_at FROM categories WHERE name_key = ? AND id <> ?',
    [key, record.id],
  );
  const incoming = { id: record.id, createdAt: data.createdAt };

  if (local !== null) {
    if (local.modified_at !== null && record.modifiedAt <= local.modified_at) {
      stats.skipped += 1;
      return;
    }
    if (clash !== null && clash.id === INBOX_CATEGORY_ID) {
      // Eski sürümlü cihaz kategoriye «Kategorisiz» adını vermiş olabilir (ADR-032); sistem
      // bölümü birleştirmeye girmez, yerel ad korunur.
      stats.skipped += 1;
      return;
    }
    if (clash !== null) {
      // Başka cihazdaki yeniden adlandırma aynı adı verdi: iki kategori birleşir.
      if (wins(incoming, { id: clash.id, createdAt: clash.created_at })) {
        await retireCategory(tx, clash.id, record.id, now);
      } else {
        await retireCategory(tx, record.id, clash.id, now);
        stats.merged += 1;
        return;
      }
      stats.merged += 1;
    }
    await tx.run('UPDATE categories SET name = ?, name_key = ?, modified_at = ? WHERE id = ?', [
      data.name,
      key,
      record.modifiedAt,
      record.id,
    ]);
    stats.applied += 1;
    return;
  }

  if (clash !== null && clash.id === INBOX_CATEGORY_ID) {
    // Sistem bölümünün adı kullanıcı kategorisine verilemez; uzaktaki kayıt atlanır.
    stats.skipped += 1;
    return;
  }
  if (clash !== null && !wins(incoming, { id: clash.id, createdAt: clash.created_at })) {
    // Aynı adlı yerel kategori daha eski: uzaktakini sil, notlarını buraya yönlendir.
    await addTombstone(tx, 'category', record.id, now);
    await enqueue(tx, 'category', record.id);
    await setSyncValue(tx, `${ALIAS_PREFIX}${record.id}`, clash.id);
    stats.merged += 1;
    return;
  }
  const colorIndex = await nextColorIndex(tx);
  await tx.run(
    `INSERT INTO categories (id, name, name_key, is_inbox, created_at, modified_at, color_index)
     VALUES (?, ?, ?, 0, ?, ?, ?)`,
    // Birleştirmede kazanan uzaktaki kayıtsa önce eklenir, sonra yerel ad ona taşınır; ad anahtarı
    // geçici olarak çakışmasın diye yerel kayıt önce emekliye ayrılır.
    clash !== null
      ? [record.id, data.name, `${key}\u0000${record.id}`, data.createdAt, record.modifiedAt, colorIndex]
      : [record.id, data.name, key, data.createdAt, record.modifiedAt, colorIndex],
  );
  if (clash !== null) {
    await retireCategory(tx, clash.id, record.id, now);
    await tx.run('UPDATE categories SET name_key = ? WHERE id = ?', [key, record.id]);
    stats.merged += 1;
  }
  stats.applied += 1;
}

async function applyNote(
  tx: SqlExecutor,
  record: SyncRecord & { entity: 'note' },
  now: string,
  stats: ApplyStats,
): Promise<void> {
  if (await hasTombstone(tx, 'note', record.id)) {
    stats.skipped += 1;
    return;
  }
  const local = await tx.getFirst<{
    modified_at: string | null;
    remind_at: string | null;
    pinned_at: string | null;
  }>(
    'SELECT modified_at, remind_at, pinned_at FROM notes WHERE id = ?',
    [record.id],
  );
  if (record.deleted) {
    if (local !== null) {
      await tx.run('DELETE FROM notes WHERE id = ?', [record.id]);
    }
    await addTombstone(tx, 'note', record.id, record.modifiedAt);
    await tx.run("DELETE FROM sync_outbox WHERE entity = 'note' AND row_id = ?", [record.id]);
    stats.applied += 1;
    return;
  }
  if (local !== null && local.modified_at !== null && record.modifiedAt <= local.modified_at) {
    stats.skipped += 1;
    return;
  }

  const data: NoteData = record.data;
  // Kategori bu cihazda yoksa: birleştirilmişse kazanana, silinmiş veya bilinmiyorsa Gelen Kutusu'na.
  let categoryId = data.categoryId;
  let changedHere = false;
  const exists = await tx.getFirst<{ id: string }>('SELECT id FROM categories WHERE id = ?', [
    categoryId,
  ]);
  if (exists === null) {
    categoryId = (await resolveAlias(tx, data.categoryId)) ?? INBOX_CATEGORY_ID;
    const target = await tx.getFirst<{ id: string }>('SELECT id FROM categories WHERE id = ?', [
      categoryId,
    ]);
    if (target === null) {
      categoryId = INBOX_CATEGORY_ID;
    }
    changedHere = true;
  }
  const modifiedAt = changedHere ? now : record.modifiedAt;
  const keptReminder = data.remindAt === undefined ? (local?.remind_at ?? null) : data.remindAt;
  const values = [
    data.text,
    categoryId,
    data.createdAt,
    data.updatedAt,
    data.kind,
    data.dueDate,
    data.completedAt,
    categoryId === INBOX_CATEGORY_ID ? data.suggestedCategory : null,
    data.categoryCorrectedAt,
    data.kind === 'task' ? keptReminder : null,
    data.pinnedAt === undefined ? (local?.pinned_at ?? null) : data.pinnedAt,
    modifiedAt,
  ];
  if (local !== null) {
    await tx.run(
      `UPDATE notes SET text = ?, category_id = ?, created_at = ?, updated_at = ?, kind = ?,
         due_date = ?, completed_at = ?, suggested_category = ?, category_corrected_at = ?,
         remind_at = ?, pinned_at = ?, modified_at = ?
       WHERE id = ?`,
      [...values, record.id],
    );
  } else {
    await tx.run(
      `INSERT INTO notes (text, category_id, created_at, updated_at, kind, due_date, completed_at,
         suggested_category, category_corrected_at, remind_at, pinned_at, modified_at, id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...values, record.id],
    );
  }
  if (changedHere) {
    await enqueue(tx, 'note', record.id);
  }
  stats.applied += 1;
}

/** Tek kaydı kayıt noktası içinde uygular: hata olursa yalnız o kaydın yarım değişiklikleri geri alınır. */
async function inSavepoint(
  tx: SqlExecutor,
  stats: ApplyStats,
  task: () => Promise<void>,
): Promise<void> {
  await tx.exec('SAVEPOINT sync_record');
  try {
    await task();
    await tx.exec('RELEASE sync_record');
  } catch {
    await tx.exec('ROLLBACK TO sync_record');
    await tx.exec('RELEASE sync_record');
    stats.skipped += 1;
  }
}

/**
 * Sunucudan gelen kayıtları tek transaction'da uygular: önce kategoriler, sonra notlar. Uygularken
 * tetikleyiciler susturulur (gelen değişiklik geri gönderilmez). Bozuk/çakışan tek kayıt atlanır,
 * diğerleri uygulanır. Kullanıcının yerelde daha yeni değişikliği ezilmez; silme her zaman kazanır.
 */
export async function applyRemoteRecords(
  db: AppDatabase,
  records: readonly SyncRecord[],
  now: string,
): Promise<ApplyStats> {
  const stats: ApplyStats = { applied: 0, skipped: 0, merged: 0 };
  if (records.length === 0) {
    return stats;
  }
  await db.transaction(async (tx) => {
    await setSyncValue(tx, SYNC_KEYS.applying, '1');
    for (const record of records) {
      if (record.entity !== 'category') {
        continue;
      }
      await inSavepoint(tx, stats, () =>
        applyCategory(tx, record as SyncRecord & { entity: 'category' }, now, stats),
      );
    }
    for (const record of records) {
      if (record.entity !== 'note') {
        continue;
      }
      await inSavepoint(tx, stats, () =>
        applyNote(tx, record as SyncRecord & { entity: 'note' }, now, stats),
      );
    }
    await setSyncValue(tx, SYNC_KEYS.applying, null);
  });
  return stats;
}
