import { checkIsolation, IsolationSetupError } from '../check';

type Row = { user_id: string; id: string };

/** Sahte sunucu; `leaky` iken satır düzeyi güvenlik yokmuş gibi davranır. */
function fakeServer({ leaky = false, writeStatus = 403 } = {}) {
  const rows: Row[] = [{ user_id: 'u-ben', id: 'n1' }];
  const calls: { url: string; body: string }[] = [];
  const reply = (status: number, body: unknown) =>
    ({ ok: status < 400, status, json: async () => body }) as Response;
  const fetch = async (url: string, init?: RequestInit) => {
    const body = typeof init?.body === 'string' ? init.body : '';
    calls.push({ url, body });
    const user = (init?.headers as Record<string, string>).Authorization?.replace('Bearer ', '');
    if (url.includes('/token')) {
      const { email, password } = JSON.parse(body) as { email: string; password: string };
      return password === 'dogru'
        ? reply(200, { access_token: `u-${email}`, user: { id: `u-${email}` } })
        : reply(400, {});
    }
    if (url.includes('/rpc/sync_push')) {
      const [record] = (JSON.parse(body) as { p_records: { id: string; deleted: boolean }[] })
        .p_records;
      if (!record.deleted) {
        rows.push({ user_id: user, id: record.id });
      }
      return reply(200, 1);
    }
    if (url.includes('/sync_records') && init?.method === 'POST') {
      return reply(writeStatus, {});
    }
    if (url.includes('/sync_records')) {
      const query = new URL(url).searchParams;
      const wantedUser = query.get('user_id')?.replace('eq.', '');
      const wantedId = query.get('id')?.replace('eq.', '');
      return reply(
        200,
        rows.filter(
          (row) =>
            (leaky || row.user_id === user) &&
            (wantedUser === undefined || row.user_id === wantedUser) &&
            (wantedId === undefined || row.id === wantedId),
        ),
      );
    }
    return reply(204, null);
  };
  return { fetch, calls };
}

const run = (server: ReturnType<typeof fakeServer>, otherEmail = 'ben', password = 'dogru') =>
  checkIsolation({
    supabaseUrl: 'https://ornek.test',
    anonKey: 'anon',
    test: { email: 'deneme', password: 'dogru' },
    other: { email: otherEmail, password },
    markerId: 'isaret',
    now: () => '2026-12-23T10:00:00.000Z',
    fetch: server.fetch,
  });

describe('hesap ayrımı kontrolü (T47)', () => {
  it('ayrım doğruysa hepsi geçer; deneme kaydı silinir, yalnız bu oturumlar kapanır', async () => {
    const server = fakeServer();
    const results = await run(server);
    expect(results.filter((result) => !result.ok)).toEqual([]);
    expect(results).toHaveLength(7);
    const logouts = server.calls.filter((call) => call.url.includes('/logout'));
    expect(logouts).toHaveLength(2);
    expect(logouts.every((call) => call.url.endsWith('scope=local'))).toBe(true);
    const reads = server.calls.filter((call) => call.url.includes('select='));
    expect(reads.every((call) => call.url.includes('select=user_id,id&'))).toBe(true);
  });

  it('sızıntıyı yakalar', async () => {
    const failed = (await run(fakeServer({ leaky: true }))).filter((result) => !result.ok);
    expect(failed).toHaveLength(3);
  });

  it('karşı hesaba yazma kabul edilirse veya yalnız biçim hatası dönerse kalır', async () => {
    for (const writeStatus of [201, 400]) {
      const failed = (await run(fakeServer({ writeStatus }))).filter((result) => !result.ok);
      expect(failed.map((result) => result.name)).toEqual(['Deneme hesabı karşı hesaba yazamıyor']);
    }
  });

  it('hatalı parola veya aynı hesap sonuç üretmeden durur', async () => {
    await expect(run(fakeServer(), 'ben', 'yanlis')).rejects.toThrow(IsolationSetupError);
    await expect(run(fakeServer(), 'deneme')).rejects.toThrow('aynı hesaba ait');
  });
});
