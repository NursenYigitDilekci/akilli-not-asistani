/**
 * Sunucu migration'larını gerçek bir Postgres'te (PGlite, bellek içi WASM) çalıştırır ve kullanıcı
 * izolasyonunu (BL-10), eşitleme kurallarını (BL-11) ve kotayı (BL-14) doğrular.
 * Çalıştırma: `npm run test:db` (Jest dışında; PGlite ESM dinamik import kullanır).
 *
 * Supabase'in `auth` şeması ve rolleri küçük bir taklitle kurulur; `auth.uid()` Supabase'deki gibi
 * `request.jwt.claim.sub` ayarından okunur. Gerçek Supabase'de ayrıca elle kontrol: docs/TEST_PLAN.md T47.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { PGlite } from "@electric-sql/pglite";

const U1 = "11111111-1111-1111-1111-111111111111";
const U2 = "22222222-2222-2222-2222-222222222222";

const AUTH_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  insert into auth.users values ('${U1}'), ('${U2}');
`;

const rec = (
  id: string,
  text: string,
  modifiedAt: string,
  deleted = false,
) => ({
  entity: "note",
  id,
  modified_at: modifiedAt,
  deleted,
  data: deleted ? null : { text },
});

type Row = { id: string; data: { text: string } | null; deleted: boolean };

describe("Supabase migration’ları (PGlite)", () => {
  const db = new PGlite();

  async function as<T>(
    user: string | null,
    role: string,
    task: () => Promise<T>,
  ): Promise<T> {
    await db.exec(`set role ${role}`);
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [
      user ?? "",
    ]);
    try {
      return await task();
    } finally {
      await db.exec("reset role");
    }
  }

  const push = (records: unknown[]) =>
    db.query("select public.sync_push($1::jsonb)", [JSON.stringify(records)]);

  const visible = async () =>
    (
      await db.query<Row>(
        "select id, data, deleted from public.sync_records order by id",
      )
    ).rows;

  before(async () => {
    await db.exec(AUTH_STUB);
    const dir = join(
      dirname(fileURLToPath(import.meta.url)),
      "..",
      "migrations",
    );
    for (const file of readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      await db.exec(readFileSync(join(dir, file), "utf8"));
    }
  });

  after(async () => {
    await db.close();
  });

  it("kullanıcı yalnız kendi kayıtlarını görür (RLS izolasyonu)", async () => {
    await as(U1, "authenticated", () =>
      push([rec("n1", "U1 notu", "2026-12-21T09:00:00.000Z")]),
    );
    await as(U2, "authenticated", () =>
      push([rec("n1", "U2 notu", "2026-12-21T09:00:00.000Z")]),
    );
    assert.deepEqual(await as(U1, "authenticated", visible), [
      { id: "n1", data: { text: "U1 notu" }, deleted: false },
    ]);
    assert.deepEqual(await as(U2, "authenticated", visible), [
      { id: "n1", data: { text: "U2 notu" }, deleted: false },
    ]);
  });

  it("anonim kullanıcı okuyamaz ve gönderemez", async () => {
    await assert.rejects(as(null, "anon", visible));
    await assert.rejects(as(null, "anon", () => push([])));
  });

  it("oturumlu kullanıcı tabloya doğrudan yazamaz (yalnız sync_push)", async () => {
    await assert.rejects(
      as(U1, "authenticated", () =>
        db.query(
          `insert into public.sync_records (user_id, entity, id, data, modified_at)
           values ($1, 'note', 'x', '{}', '2026-12-21T09:00:00.000Z')`,
          [U2],
        ),
      ),
    );
    await assert.rejects(
      as(U1, "authenticated", () =>
        db.query(`update public.sync_records set deleted = true`),
      ),
    );
    await assert.rejects(
      as(U1, "authenticated", () =>
        db.query(`delete from public.sync_records`),
      ),
    );
  });

  it("son yazan kazanır; eski sürüm yok sayılır", async () => {
    await as(U1, "authenticated", () =>
      push([rec("n2", "eski", "2026-12-21T09:00:00.000Z")]),
    );
    await as(U1, "authenticated", () =>
      push([rec("n2", "yeni", "2026-12-21T10:00:00.000Z")]),
    );
    await as(U1, "authenticated", () =>
      push([rec("n2", "daha eski", "2026-12-21T08:00:00.000Z")]),
    );
    const rows = await as(U1, "authenticated", visible);
    assert.deepEqual(rows.find((row) => row.id === "n2")?.data, {
      text: "yeni",
    });
  });

  it("silme kazanır ve geri alınamaz; server_seq artar", async () => {
    const seq = async () =>
      Number(
        (
          await db.query<{ server_seq: string }>(
            `select server_seq from public.sync_records where id = 'n3'`,
          )
        ).rows[0]?.server_seq,
      );
    await as(U1, "authenticated", () =>
      push([rec("n3", "sil beni", "2026-12-21T10:00:00.000Z")]),
    );
    const beforeSeq = await as(U1, "authenticated", seq);
    await as(U1, "authenticated", () =>
      push([rec("n3", "", "2026-12-21T09:00:00.000Z", true)]),
    );
    const afterSeq = await as(U1, "authenticated", seq);
    assert.ok(afterSeq > beforeSeq);
    await as(U1, "authenticated", () =>
      push([rec("n3", "geri gel", "2030-01-01T00:00:00.000Z")]),
    );
    const row = (await as(U1, "authenticated", visible)).find(
      (r) => r.id === "n3",
    );
    assert.deepEqual(row, { id: "n3", data: null, deleted: true });
  });

  it("bozuk zaman damgası ve çok büyük grup reddedilir", async () => {
    await assert.rejects(
      as(U1, "authenticated", () => push([rec("n4", "x", "dün")])),
    );
    const many = Array.from({ length: 501 }, (_, i) =>
      rec(`m${i}`, "x", "2026-12-21T09:00:00.000Z"),
    );
    await assert.rejects(as(U1, "authenticated", () => push(many)));
  });

  it("kota: dakika ve gün sınırı; istemci çağıramaz, yalnız sunucu", async () => {
    await assert.rejects(
      as(U1, "authenticated", () =>
        db.query(`select public.consume_ai_quota($1, 2, 3)`, [U1]),
      ),
    );
    const take = async (user: string, minute: number, day: number) =>
      (
        await as(null, "service_role", () =>
          db.query<{ consume_ai_quota: string }>(
            `select public.consume_ai_quota($1, $2, $3)`,
            [user, minute, day],
          ),
        )
      ).rows[0].consume_ai_quota;
    assert.equal(await take(U1, 2, 3), "ok");
    assert.equal(await take(U1, 2, 3), "ok");
    assert.equal(await take(U1, 2, 3), "rate_limited");
    assert.equal(await take(U1, 10, 3), "ok");
    assert.equal(await take(U1, 10, 3), "daily_quota");
    assert.equal(await take(U2, 1, 1), "ok");
  });

  it("hesap silinince eşitleme kayıtları ve sayaçlar da silinir", async () => {
    await db.query(`delete from auth.users where id = $1`, [U2]);
    const left = await db.query<{ n: number }>(
      `select (select count(*) from public.sync_records where user_id = $1)::int
            + (select count(*) from public.ai_quota where user_id = $1)::int as n`,
      [U2],
    );
    assert.equal(left.rows[0].n, 0);
  });
});
