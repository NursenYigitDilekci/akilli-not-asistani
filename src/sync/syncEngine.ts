import type { AppDatabase } from "../data/database";
import type { SyncRemote } from "./syncRemote";
import { SyncAuthError } from "./syncRemote";
import {
  ackOutbox,
  applyRemoteRecords,
  countOutbox,
  enqueueAll,
  getSyncValue,
  readOutboxBatch,
  setSyncValue,
  SYNC_KEYS,
} from "./syncRepository";
import type { SyncRecord } from "./syncTypes";

/**
 * Tek eşitleme turu (BL-11, ADR-021): önce çek ve uygula, sonra yerel değişiklikleri gönder.
 *
 * - Eşitleme kapalıysa hiçbir şey yapılmaz.
 * - Cihaz bir hesaba bağlanır; başka hesapla girilirse kullanıcıya sorulmadan veri karışmaz
 *   (`other_account`).
 * - Çekmede imleçten biraz geriye bakılır (`PULL_LOOKBACK`): sunucuda geç biten bir yazım
 *   kaçırılmasın; uygulama tekrar gelen kayıtları yok sayar.
 */
export const PULL_PAGE_SIZE = 500;
export const PUSH_BATCH_SIZE = 200;
export const PULL_LOOKBACK = 100;
/** Bir turda en fazla bu kadar sayfa (sonsuz döngü koruması). */
const MAX_PAGES = 50;

export type SyncOutcome =
  | { kind: "disabled" }
  | { kind: "signed_out" }
  | { kind: "other_account" }
  | { kind: "ok"; pulled: number; pushed: number; merged: number }
  | { kind: "error"; message: string };

export type SyncDeps = {
  db: AppDatabase;
  remote: SyncRemote;
  /** Oturumdaki kullanıcının kimliği; oturum yoksa null. */
  getUserId: () => Promise<string | null>;
  now: () => string;
};

export async function isSyncEnabled(db: AppDatabase): Promise<boolean> {
  return (await getSyncValue(db, SYNC_KEYS.enabled)) === "1";
}

/**
 * Eşitlemeyi açar ve cihazı bu hesaba bağlar. Cihaz başka hesaba bağlıysa ve `rebind` verilmediyse
 * `other_account` döner. Bağlanınca tüm yerel kayıtlar gönderilecek olarak işaretlenir.
 */
export async function enableSync(
  db: AppDatabase,
  userId: string,
  options: { rebind?: boolean } = {},
): Promise<"enabled" | "other_account"> {
  const bound = await getSyncValue(db, SYNC_KEYS.boundUser);
  if (bound !== null && bound !== userId && !options.rebind) {
    return "other_account";
  }
  if (bound !== userId) {
    await setSyncValue(db, SYNC_KEYS.boundUser, userId);
    await setSyncValue(db, SYNC_KEYS.cursor, "0");
    await enqueueAll(db);
  }
  await setSyncValue(db, SYNC_KEYS.enabled, "1");
  await setSyncValue(db, SYNC_KEYS.lastError, null);
  return "enabled";
}

export async function disableSync(db: AppDatabase): Promise<void> {
  await setSyncValue(db, SYNC_KEYS.enabled, "0");
}

export async function syncOnce(deps: SyncDeps): Promise<SyncOutcome> {
  const { db, remote, now } = deps;
  if (!(await isSyncEnabled(db))) {
    return { kind: "disabled" };
  }
  let userId: string | null;
  try {
    userId = await deps.getUserId();
  } catch {
    return { kind: "error", message: "Hesap bilgisi alınamadı." };
  }
  if (userId === null) {
    return { kind: "signed_out" };
  }
  const bound = await getSyncValue(db, SYNC_KEYS.boundUser);
  if (bound !== null && bound !== userId) {
    return { kind: "other_account" };
  }
  if (bound === null) {
    await enableSync(db, userId);
  }

  try {
    // 1) Çek: tüm sayfaları topla, sonra tek seferde uygula (kategoriler notlardan önce).
    const cursor = Number(await getSyncValue(db, SYNC_KEYS.cursor)) || 0;
    let after = Math.max(0, cursor - PULL_LOOKBACK);
    let maxSeq = cursor;
    const records: SyncRecord[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const result = await remote.pull(after, PULL_PAGE_SIZE);
      for (const row of result.rows) {
        records.push(row.record);
      }
      maxSeq = Math.max(maxSeq, result.maxSeq);
      if (result.rawCount < PULL_PAGE_SIZE || result.maxSeq <= after) {
        break;
      }
      after = result.maxSeq;
    }
    const stats = await applyRemoteRecords(db, records, now());
    await setSyncValue(db, SYNC_KEYS.cursor, String(maxSeq));

    // 2) Gönder: giden kutusu boşalana kadar (veya üst sınıra kadar).
    let pushed = 0;
    for (let batch = 0; batch < MAX_PAGES; batch++) {
      const { entries, records: outgoing } = await readOutboxBatch(
        db,
        PUSH_BATCH_SIZE,
        now(),
      );
      if (entries.length === 0) {
        break;
      }
      await remote.push(outgoing);
      await ackOutbox(db, entries);
      pushed += outgoing.length;
    }

    await setSyncValue(db, SYNC_KEYS.lastSyncAt, now());
    await setSyncValue(db, SYNC_KEYS.lastError, null);
    return { kind: "ok", pulled: stats.applied, pushed, merged: stats.merged };
  } catch (error) {
    if (error instanceof SyncAuthError) {
      return { kind: "signed_out" };
    }
    const message =
      "Eşitleme tamamlanamadı; bağlantı gelince tekrar denenecek.";
    await setSyncValue(db, SYNC_KEYS.lastError, message).catch(() => undefined);
    return { kind: "error", message };
  }
}

export type SyncStatus = {
  enabled: boolean;
  boundUser: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  pending: number;
};

/** Ayarlar ekranı için eşitleme durumu. */
export async function getSyncStatus(db: AppDatabase): Promise<SyncStatus> {
  const [enabled, boundUser, lastSyncAt, lastError, pending] =
    await Promise.all([
      isSyncEnabled(db),
      getSyncValue(db, SYNC_KEYS.boundUser),
      getSyncValue(db, SYNC_KEYS.lastSyncAt),
      getSyncValue(db, SYNC_KEYS.lastError),
      countOutbox(db),
    ]);
  return { enabled, boundUser, lastSyncAt, lastError, pending };
}

/**
 * Hesap silinince: eşitleme kapatılır ve cihazın hesap bağı, imleci ve giden kutusu temizlenir.
 * Yerel notlar kalır; sonra başka bir hesapla açılırsa hepsi yeniden gönderilir.
 */
export async function resetSyncBinding(db: AppDatabase): Promise<void> {
  await db.transaction(async (tx) => {
    await setSyncValue(tx, SYNC_KEYS.enabled, "0");
    await setSyncValue(tx, SYNC_KEYS.boundUser, null);
    await setSyncValue(tx, SYNC_KEYS.cursor, null);
    await setSyncValue(tx, SYNC_KEYS.lastSyncAt, null);
    await setSyncValue(tx, SYNC_KEYS.lastError, null);
    await tx.run("DELETE FROM sync_outbox");
  });
}
