import { toCsv } from '../domain/csv';
import { localDateKey } from '../domain/localDate';
import type { SqlExecutor } from './database';

/**
 * Verilerin dışa aktarımı: kullanıcının notlarını ve kategorilerini okunabilir JSON olarak
 * kendisine vermesi (veri taşınabilirliği; gizlilik politikası «verini alma» hakkı). İşlenmemiş
 * girişler de eklenir ki bekleyen bir metin kaybolmasın. Uygulama ayarları, eşitleme durumu
 * ve çöp kutusu eklenmez.
 */
export const EXPORT_FORMAT = 'akilli-not-export';
export const EXPORT_VERSION = 1;

export type ExportData = {
  format: typeof EXPORT_FORMAT;
  version: typeof EXPORT_VERSION;
  exportedAt: string;
  categories: { id: string; name: string; isInbox: boolean; createdAt: string }[];
  notes: {
    id: string;
    text: string;
    categoryId: string;
    categoryName: string;
    kind: 'note' | 'task';
    dueDate: string | null;
    completedAt: string | null;
    remindAt: string | null;
    pinnedAt: string | null;
    createdAt: string;
    updatedAt: string;
  }[];
  pendingInputs: { id: string; text: string; status: string; createdAt: string }[];
};

export async function buildExport(db: SqlExecutor, exportedAt: string): Promise<ExportData> {
  const categories = await db.getAll<{
    id: string;
    name: string;
    is_inbox: number;
    created_at: string;
  }>('SELECT id, name, is_inbox, created_at FROM categories ORDER BY is_inbox DESC, name');
  const notes = await db.getAll<{
    id: string;
    text: string;
    category_id: string;
    category_name: string;
    kind: 'note' | 'task';
    due_date: string | null;
    completed_at: string | null;
    remind_at: string | null;
    pinned_at: string | null;
    created_at: string;
    updated_at: string;
  }>(
    `SELECT n.id, n.text, n.category_id, c.name AS category_name, n.kind, n.due_date,
            n.completed_at, n.remind_at, n.pinned_at, n.created_at, n.updated_at
     FROM notes n JOIN categories c ON c.id = n.category_id
     ORDER BY n.created_at, n.id`,
  );
  const inputs = await db.getAll<{
    id: string;
    raw_text: string | null;
    status: string;
    created_at: string;
  }>(
    `SELECT id, raw_text, status, created_at FROM note_inputs
     WHERE status <> 'processed' AND raw_text IS NOT NULL ORDER BY created_at`,
  );
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt,
    categories: categories.map((row) => ({
      id: row.id,
      name: row.name,
      isInbox: row.is_inbox === 1,
      createdAt: row.created_at,
    })),
    notes: notes.map((row) => ({
      id: row.id,
      text: row.text,
      categoryId: row.category_id,
      categoryName: row.category_name,
      kind: row.kind,
      dueDate: row.due_date,
      completedAt: row.completed_at,
      remindAt: row.remind_at,
      pinnedAt: row.pinned_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    pendingInputs: inputs.map((row) => ({
      id: row.id,
      text: row.raw_text ?? '',
      status: row.status,
      createdAt: row.created_at,
    })),
  };
}

/** Yerel gün ve saat; tablo programları bu biçimi tarih olarak tanır. */
function localDateTime(iso: string): string {
  const date = new Date(iso);
  const time = [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0'));
  return `${localDateKey(date)} ${time.join(':')}`;
}

/** Excel'de açılan tablo (BL-27): her not bir satır; ayrılmamış girişler sonda. */
export function exportToCsv(data: ExportData): string {
  return toCsv([
    [
      'Metin',
      'Kategori',
      'Tür',
      'Durum',
      'Tarih',
      'Hatırlatma',
      'Öne çıkan',
      'Oluşturulma',
      'Son değişiklik',
    ],
    ...data.notes.map((note) => [
      note.text,
      note.categoryName,
      note.kind === 'task' ? 'Görev' : 'Not',
      note.kind !== 'task' ? '' : note.completedAt === null ? 'Açık' : 'Tamamlandı',
      note.dueDate ?? '',
      note.remindAt?.replace('T', ' ') ?? '',
      note.pinnedAt === null ? '' : 'Evet',
      localDateTime(note.createdAt),
      localDateTime(note.updatedAt),
    ]),
    ...data.pendingInputs.map((input) => [
      input.text,
      '',
      'Ayrılmamış giriş',
      '',
      '',
      '',
      '',
      localDateTime(input.createdAt),
      '',
    ]),
  ]);
}

export type ExportFormat = 'csv' | 'json';

/** Dosya adı: akilli-not-2026-12-21.csv */
export function exportFileName(exportedAt: string, format: ExportFormat): string {
  return `akilli-not-${exportedAt.slice(0, 10)}.${format}`;
}
