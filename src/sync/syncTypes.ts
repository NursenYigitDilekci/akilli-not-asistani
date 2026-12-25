/**
 * Bulut eşitleme sözleşmesi (BL-11, ADR-021). Sunucuda tek tablo vardır: `public.sync_records`
 * (kullanıcı, varlık türü, kimlik, `data` JSON, `modified_at`, `deleted`, `server_seq`). Satır düzeyinde
 * güvenlik her kullanıcıyı yalnız kendi kayıtlarına sınırlar (BL-10).
 *
 * Kurallar: «son yazan kazanır» (`modified_at`); silme her zaman kazanır ve geri alınmaz (silinen
 * kayıt yeniden belirmez). Ham girişler (`note_inputs`) ve ayarlar eşitlenmez.
 */
import { isDateKey } from '../domain/localDate';
import { isReminderAt } from '../domain/noteReminder';

export type SyncEntity = 'category' | 'note';

export type CategoryData = { name: string; createdAt: string };

export type NoteData = {
  text: string;
  categoryId: string;
  createdAt: string;
  updatedAt: string;
  kind: 'note' | 'task';
  dueDate: string | null;
  completedAt: string | null;
  suggestedCategory: string | null;
  categoryCorrectedAt: string | null;
  /**
   * Görev hatırlatması (BL-21). Alan hiç yoksa (`undefined`) kaydı bu özelliği bilmeyen eski sürüm
   * yazmıştır; yereldeki hatırlatma korunur.
   */
  remindAt?: string | null;
  /** Öne çıkarma (BL-28); `remindAt` gibi, alan yoksa yereldeki değer korunur. */
  pinnedAt?: string | null;
};

export type SyncRecord =
  | {
      entity: 'category';
      id: string;
      modifiedAt: string;
      deleted: false;
      data: CategoryData;
    }
  | {
      entity: 'note';
      id: string;
      modifiedAt: string;
      deleted: false;
      data: NoteData;
    }
  | {
      entity: SyncEntity;
      id: string;
      modifiedAt: string;
      deleted: true;
      data: null;
    };

/** Sunucudan gelen ham satır (`server_seq` imleç için). */
export type RemoteRow = { record: SyncRecord; serverSeq: number };

/** JS `toISOString` biçimi; hem SQLite tetikleyicisi hem uygulama bu biçimi üretir. */
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && ISO.test(value);
}

/** Bir kaydın en fazla boyutları (sunucu ayrıca sınırlar). */
export const MAX_TEXT_LENGTH = 20_000;
export const MAX_NAME_LENGTH = 200;
export const MAX_ID_LENGTH = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | null | undefined {
  if (value === null || value === undefined) {
    return null;
  }
  return typeof value === 'string' ? value : undefined;
}

function parseCategoryData(value: unknown): CategoryData | null {
  if (!isRecord(value)) {
    return null;
  }
  const { name, createdAt } = value;
  if (
    typeof name !== 'string' ||
    name.trim().length === 0 ||
    name.length > MAX_NAME_LENGTH ||
    typeof createdAt !== 'string' ||
    createdAt.length === 0
  ) {
    return null;
  }
  return { name: name.trim(), createdAt };
}

function parseRemindAt(value: unknown, kind: 'note' | 'task'): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  return kind === 'task' && typeof value === 'string' && isReminderAt(value) ? value : null;
}

function parseNoteData(value: unknown): NoteData | null {
  if (!isRecord(value)) {
    return null;
  }
  const { text, categoryId, createdAt, updatedAt, kind } = value;
  if (
    typeof text !== 'string' ||
    text.trim().length === 0 ||
    text.length > MAX_TEXT_LENGTH ||
    typeof categoryId !== 'string' ||
    categoryId.length === 0 ||
    categoryId.length > MAX_ID_LENGTH ||
    typeof createdAt !== 'string' ||
    typeof updatedAt !== 'string'
  ) {
    return null;
  }
  const dueDate = optionalString(value.dueDate);
  const completedAt = optionalString(value.completedAt);
  const suggestedCategory = optionalString(value.suggestedCategory);
  const categoryCorrectedAt = optionalString(value.categoryCorrectedAt);
  if (
    dueDate === undefined ||
    completedAt === undefined ||
    suggestedCategory === undefined ||
    categoryCorrectedAt === undefined
  ) {
    return null;
  }
  const noteKind = kind === 'task' ? 'task' : 'note';
  return {
    text,
    categoryId,
    createdAt,
    updatedAt,
    kind: noteKind,
    // Bozuk tarih notu düşürmez, yalnız o alan boş kalır (D-13 ile aynı ilke).
    dueDate: dueDate !== null && isDateKey(dueDate) ? dueDate : null,
    completedAt: noteKind === 'task' ? completedAt : null,
    suggestedCategory:
      suggestedCategory !== null && suggestedCategory.trim().length > 0 ? suggestedCategory : null,
    categoryCorrectedAt,
    remindAt: parseRemindAt(value.remindAt, noteKind),
    pinnedAt:
      value.pinnedAt === undefined
        ? undefined
        : isIsoTimestamp(value.pinnedAt)
          ? value.pinnedAt
          : null,
  };
}

/**
 * Sunucu satırını doğrular. Kendi verimiz olsa da güvenilmeyen girdi gibi ele alınır: bozuk satır
 * `null` döner ve atlanır (eşitlemenin geri kalanını durdurmaz).
 */
export function parseRemoteRow(value: unknown): RemoteRow | null {
  if (!isRecord(value)) {
    return null;
  }
  const { entity, id, modified_at, deleted, server_seq, data } = value;
  if (
    (entity !== 'category' && entity !== 'note') ||
    typeof id !== 'string' ||
    id.length === 0 ||
    id.length > MAX_ID_LENGTH ||
    !isIsoTimestamp(modified_at) ||
    typeof server_seq !== 'number' ||
    !Number.isFinite(server_seq)
  ) {
    return null;
  }
  if (deleted === true) {
    return {
      serverSeq: server_seq,
      record: {
        entity,
        id,
        modifiedAt: modified_at,
        deleted: true,
        data: null,
      },
    };
  }
  if (entity === 'category') {
    const parsed = parseCategoryData(data);
    return parsed === null
      ? null
      : {
          serverSeq: server_seq,
          record: {
            entity,
            id,
            modifiedAt: modified_at,
            deleted: false,
            data: parsed,
          },
        };
  }
  const parsed = parseNoteData(data);
  return parsed === null
    ? null
    : {
        serverSeq: server_seq,
        record: {
          entity,
          id,
          modifiedAt: modified_at,
          deleted: false,
          data: parsed,
        },
      };
}
