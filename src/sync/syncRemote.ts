import type { FetchLike } from "../auth/authClient";
import { parseRemoteRow, type RemoteRow, type SyncRecord } from "./syncTypes";

/**
 * Eşitleme sunucusu (Supabase PostgREST; BL-11, ADR-021). İstekler kullanıcının oturum belirteciyle
 * gider; satır düzeyinde güvenlik (RLS) her kullanıcıyı kendi kayıtlarına sınırlar. Sunucu tarafında
 * ayrıca bir anahtar yoktur.
 */
export interface SyncRemote {
  /** `afterSeq`'ten sonraki en fazla `limit` kayıt, `server_seq` sırasıyla. Bozuk satırlar atlanır. */
  pull(
    afterSeq: number,
    limit: number,
  ): Promise<{ rows: RemoteRow[]; rawCount: number; maxSeq: number }>;
  /** Kayıtları gönderir; sunucu «son yazan kazanır» ve «silme kazanır» kurallarını uygular. */
  push(records: readonly SyncRecord[]): Promise<void>;
}

export class SyncAuthError extends Error {
  constructor() {
    super("Eşitleme için oturum gerekli");
    this.name = "SyncAuthError";
  }
}

export class SyncServerError extends Error {
  constructor(readonly status: number) {
    super(`Eşitleme sunucusu hatası (${status})`);
    this.name = "SyncServerError";
  }
}

export function createSyncRemote(deps: {
  supabaseUrl: string;
  anonKey: string;
  getAccessToken: (options?: {
    forceRefresh?: boolean;
  }) => Promise<string | null>;
  fetch?: FetchLike;
}): SyncRemote {
  const doFetch: FetchLike = deps.fetch ?? ((url, init) => fetch(url, init));

  /** Oturumla istek atar; 401'de belirteci bir kez yeniler. */
  async function send(url: string, init: RequestInit): Promise<Response> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await deps.getAccessToken(
        attempt === 0 ? undefined : { forceRefresh: true },
      );
      if (token === null) {
        throw new SyncAuthError();
      }
      const response = await doFetch(url, {
        ...init,
        headers: {
          ...(init.headers as Record<string, string> | undefined),
          apikey: deps.anonKey,
          Authorization: `Bearer ${token}`,
        },
      });
      if (response.status !== 401) {
        return response;
      }
    }
    throw new SyncAuthError();
  }

  return {
    async pull(afterSeq, limit) {
      const url =
        `${deps.supabaseUrl}/rest/v1/sync_records` +
        `?select=entity,id,data,modified_at,deleted,server_seq` +
        `&server_seq=gt.${Math.max(0, Math.floor(afterSeq))}` +
        `&order=server_seq.asc&limit=${limit}`;
      const response = await send(url, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new SyncServerError(response.status);
      }
      const body: unknown = await response.json().catch(() => null);
      if (!Array.isArray(body)) {
        throw new SyncServerError(response.status);
      }
      let maxSeq = afterSeq;
      const rows: RemoteRow[] = [];
      for (const item of body) {
        const seq = (item as { server_seq?: unknown })?.server_seq;
        if (typeof seq === "number" && seq > maxSeq) {
          maxSeq = seq;
        }
        const row = parseRemoteRow(item);
        if (row !== null) {
          rows.push(row);
        }
      }
      return { rows, rawCount: body.length, maxSeq };
    },

    async push(records) {
      if (records.length === 0) {
        return;
      }
      const response = await send(`${deps.supabaseUrl}/rest/v1/rpc/sync_push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          p_records: records.map((record) => ({
            entity: record.entity,
            id: record.id,
            modified_at: record.modifiedAt,
            deleted: record.deleted,
            data: record.data,
          })),
        }),
      });
      if (!response.ok) {
        throw new SyncServerError(response.status);
      }
    },
  };
}
