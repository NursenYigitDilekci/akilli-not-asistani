/**
 * YALNIZ TESTLER İÇİN: `supabase/migrations/*_sync.sql` içindeki `sync_push` ve RLS kurallarının
 * bellek içi karşılığı. Her cihaz kendi kullanıcı kimliğiyle bağlanır; başka kullanıcının
 * kayıtlarını göremez.
 */
import type { SyncRemote } from "../syncRemote";
import { parseRemoteRow, type RemoteRow, type SyncRecord } from "../syncTypes";

type Stored = {
  userId: string;
  entity: string;
  id: string;
  data: unknown;
  modifiedAt: string;
  deleted: boolean;
  seq: number;
};

export function createFakeSyncServer() {
  const rows = new Map<string, Stored>();
  let seq = 0;
  let pushCalls = 0;

  function remoteFor(
    userId: string,
    options: { failPush?: () => boolean } = {},
  ): SyncRemote {
    return {
      async pull(afterSeq, limit) {
        const visible = [...rows.values()]
          .filter((row) => row.userId === userId && row.seq > afterSeq)
          .sort((a, b) => a.seq - b.seq)
          .slice(0, limit);
        const parsed: RemoteRow[] = [];
        let maxSeq = afterSeq;
        for (const row of visible) {
          maxSeq = Math.max(maxSeq, row.seq);
          const remote = parseRemoteRow({
            entity: row.entity,
            id: row.id,
            data: row.data,
            modified_at: row.modifiedAt,
            deleted: row.deleted,
            server_seq: row.seq,
          });
          if (remote !== null) {
            parsed.push(remote);
          }
        }
        return { rows: parsed, rawCount: visible.length, maxSeq };
      },
      async push(records: readonly SyncRecord[]) {
        pushCalls += 1;
        if (options.failPush?.()) {
          throw new Error("ağ hatası");
        }
        for (const record of records) {
          const key = `${userId}|${record.entity}|${record.id}`;
          const existing = rows.get(key);
          if (existing === undefined) {
            rows.set(key, {
              userId,
              entity: record.entity,
              id: record.id,
              data: record.deleted ? null : record.data,
              modifiedAt: record.modifiedAt,
              deleted: record.deleted,
              seq: ++seq,
            });
            continue;
          }
          if (existing.deleted) {
            continue;
          }
          if (record.deleted || record.modifiedAt > existing.modifiedAt) {
            rows.set(key, {
              ...existing,
              data: record.deleted ? null : record.data,
              modifiedAt: record.modifiedAt,
              deleted: record.deleted,
              seq: ++seq,
            });
          }
        }
      },
    };
  }

  return {
    remoteFor,
    rows,
    /** Elle bozuk satır eklemek için. */
    insertRaw(row: Omit<Stored, "seq">) {
      rows.set(`${row.userId}|${row.entity}|${row.id}`, { ...row, seq: ++seq });
    },
    pushCalls: () => pushCalls,
  };
}
