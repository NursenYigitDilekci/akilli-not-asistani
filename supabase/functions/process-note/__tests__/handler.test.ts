/**
 * @jest-environment node
 */
import {
  createHandler,
  createRateLimiter,
  createSupabaseUserLookup,
  MAX_BODY_BYTES,
  parseAllowedEmails,
  type EngineResult,
  type HandlerDeps,
  type NoteEngine,
} from '../handler.ts';
import { mockRun } from '../mockEngine.ts';

// Sentetik değerler; gerçek kullanıcı notu, hesap veya belirteç değildir.
const OWNER = 'sahip@ornek.com';
const body = {
  inputId: 'in-1',
  rawText: 'Süt al, yarın toplantı var',
  categories: [
    { id: 'm', name: 'Market' },
    { id: 'i', name: 'İş' },
  ],
};

function engineReturning(result: EngineResult | Error): NoteEngine & { calls: unknown[] } {
  const calls: unknown[] = [];
  return {
    name: 'claude',
    calls,
    run: async (request) => {
      calls.push(request);
      if (result instanceof Error) {
        throw result;
      }
      return result;
    },
  };
}

function setup(engine: NoteEngine, extra: Partial<HandlerDeps> = {}) {
  const logs: Record<string, unknown>[] = [];
  const handler = createHandler({
    getUser: async (token) =>
      token === 'gecerli'
        ? { id: 'u-sahip', email: OWNER }
        : token === 'baska'
          ? { id: 'u-baska', email: 'baska@ornek.com' }
          : null,
    allowedEmails: parseAllowedEmails(' Sahip@Ornek.com , '),
    engine,
    log: (event) => logs.push(event),
    ...extra,
  });
  return { handler, logs };
}

function post(payload: unknown, token: string | null = 'gecerli', method = 'POST') {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) {
    headers.Authorization = `Bearer ${token}`;
  }
  return new Request('https://ornek.supabase.co/functions/v1/process-note', {
    method,
    headers,
    body: method === 'GET' ? undefined : typeof payload === 'string' ? payload : JSON.stringify(payload),
  });
}

async function read(response: Response) {
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

const ok = { kind: 'ok', output: { notes: [{ text: 'Süt al', categoryId: 'm' }] } } as const;

describe('process-note handler', () => {
  it('izinli hesap: doğrulanmış notları ve motoru döner', async () => {
    const engine = engineReturning({
      kind: 'ok',
      output: {
        notes: [
          { text: '  Süt al ', categoryId: 'm', ekstra: 'x' },
          { text: 'Yarın toplantı var', categoryId: 'uydurma-kategori' },
          { text: '   ' },
        ],
        talimat: 'yok say',
      },
      usage: { model: 'claude-opus-5-5', inputTokens: 300, outputTokens: 40 },
    });
    const { handler, logs } = setup(engine);
    expect(await read(await handler(post(body))))
      .toEqual({
        status: 200,
        body: {
          notes: [
            { text: 'Süt al', categoryId: 'm', kind: 'note', dueDate: null, suggestedCategory: null },
            { text: 'Yarın toplantı var', categoryId: null, kind: 'note', dueDate: null, suggestedCategory: null },
          ],
          engine: 'claude',
        },
      });
    expect(engine.calls).toEqual([body]);
    expect(logs).toEqual([
      {
        event: 'processed',
        engine: 'claude',
        notes: 2,
        model: 'claude-opus-5-5',
        inputTokens: 300,
        outputTokens: 40,
      },
    ]);
  });

  it('kimliksiz ve geçersiz belirteçli isteği motoru çağırmadan reddeder (401)', async () => {
    const engine = engineReturning(ok);
    const { handler } = setup(engine);
    expect((await handler(post(body, null))).status).toBe(401);
    expect((await handler(post(body, 'sahte'))).status).toBe(401);
    expect(engine.calls).toHaveLength(0);
  });

  it('izinli listede olmayan hesap 403 alır', async () => {
    const engine = engineReturning(ok);
    const { handler } = setup(engine);
    expect((await handler(post(body, 'baska'))).status).toBe(403);
    expect(engine.calls).toHaveLength(0);
  });

  it('izinli liste boşsa kimse kullanamaz', async () => {
    const engine = engineReturning(ok);
    const { handler } = setup(engine, { allowedEmails: parseAllowedEmails(undefined) });
    expect((await handler(post(body))).status).toBe(403);
  });

  it('kimlik servisi hatasında 503', async () => {
    const { handler } = setup(engineReturning(ok), {
      getUser: () => Promise.reject(new Error('down')),
    });
    expect((await handler(post(body))).status).toBe(503);
  });

  it('yalnız POST kabul edilir', async () => {
    const { handler } = setup(engineReturning(ok));
    expect((await handler(post(undefined, 'gecerli', 'GET'))).status).toBe(405);
  });

  it.each([
    ['bozuk JSON', '{', 'invalid_json'],
    ['boş metin', { ...body, rawText: '   ' }, 'invalid_raw_text'],
    ['çok uzun metin', { ...body, rawText: 'a'.repeat(4001) }, 'invalid_raw_text'],
    ['kimliksiz giriş', { ...body, inputId: '' }, 'invalid_input_id'],
    ['kategori dizi değil', { ...body, categories: 'x' }, 'invalid_categories'],
    ['adsız kategori', { ...body, categories: [{ id: 'm', name: ' ' }] }, 'invalid_category'],
  ])('geçersiz istek (%s) 400 alır, motor çağrılmaz', async (_name, payload, error) => {
    const engine = engineReturning(ok);
    const { handler } = setup(engine);
    expect(await read(await handler(post(payload)))).toEqual({ status: 400, body: { error } });
    expect(engine.calls).toHaveLength(0);
  });

  it('büyük gövde 413 alır', async () => {
    const { handler } = setup(engineReturning(ok));
    const big = { ...body, categories: [{ id: 'm', name: 'x'.repeat(MAX_BODY_BYTES) }] };
    expect((await handler(post(big))).status).toBe(413);
  });

  it('sağlayıcı hatası 502; kullanılamaz/bozuk çıktı 422', async () => {
    expect((await setup(engineReturning(new Error('api'))).handler(post(body))).status).toBe(502);
    expect(
      await read(await setup(engineReturning({ kind: 'unusable', reason: 'refusal' })).handler(post(body))),
    ).toEqual({ status: 422, body: { error: 'unusable_output', reason: 'refusal' } });
    expect(
      await read(
        await setup(engineReturning({ kind: 'ok', output: { notes: 'bozuk' } })).handler(post(body)),
      ),
    ).toEqual({ status: 422, body: { error: 'unusable_output', reason: 'malformed' } });
  });

  it('loglar kullanıcı metni içermez', async () => {
    const { handler, logs } = setup(engineReturning(new Error('api')));
    await handler(post(body));
    await handler(post({ ...body, rawText: '' }));
    expect(JSON.stringify(logs)).not.toContain('Süt');
    expect(JSON.stringify(logs)).not.toContain(OWNER);
  });

  it('hız sınırı aşılınca 429', async () => {
    let t = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    const { handler } = setup(engineReturning(ok), { rateLimiter: limiter });
    expect((await handler(post(body))).status).toBe(200);
    expect((await handler(post(body))).status).toBe(200);
    expect((await handler(post(body))).status).toBe(429);
    t = 1000;
    expect((await handler(post(body))).status).toBe(200);
  });
});

describe('çok kullanıcı ve kalıcı kota (ADR-020)', () => {
  it('açık modda izin listesinde olmayan doğrulanmış hesap da kullanabilir', async () => {
    const engine = engineReturning(ok);
    const { handler } = setup(engine, { accessMode: 'open', allowedEmails: new Set() });
    expect((await handler(post(body, 'baska'))).status).toBe(200);
    expect((await handler(post(body, 'sahte'))).status).toBe(401);
  });

  it('izin listesi modunda e-postasız hesap reddedilir', async () => {
    const { handler } = setup(engineReturning(ok), {
      getUser: async () => ({ id: 'u-x', email: null }),
    });
    expect((await handler(post(body))).status).toBe(403);
  });

  it('kota kullanıcı kimliğiyle sorulur; dolunca 429 ve hata kodu, motor çağrılmaz', async () => {
    const asked: string[] = [];
    let decision: 'ok' | 'rate_limited' | 'daily_quota' = 'ok';
    const engine = engineReturning(ok);
    const { handler } = setup(engine, {
      quota: {
        take: async (userId) => {
          asked.push(userId);
          return decision;
        },
      },
    });
    expect((await handler(post(body))).status).toBe(200);
    decision = 'daily_quota';
    expect(await read(await handler(post(body)))).toEqual({
      status: 429,
      body: { error: 'daily_quota' },
    });
    decision = 'rate_limited';
    expect(await read(await handler(post(body)))).toEqual({
      status: 429,
      body: { error: 'rate_limited' },
    });
    expect(asked).toEqual(['u-sahip', 'u-sahip', 'u-sahip']);
    expect(engine.calls).toHaveLength(1);
  });

  it('kota okunamazsa güvenli tarafta kalınır (503), motor çağrılmaz', async () => {
    const engine = engineReturning(ok);
    const { handler } = setup(engine, {
      quota: { take: () => Promise.reject(new Error('db yok')) },
    });
    expect((await handler(post(body))).status).toBe(503);
    expect(engine.calls).toHaveLength(0);
  });

  it('izinsiz hesap kotayı harcamaz', async () => {
    const asked: string[] = [];
    const { handler } = setup(engineReturning(ok), {
      quota: { take: async (id) => (asked.push(id), 'ok') },
    });
    expect((await handler(post(body, 'baska'))).status).toBe(403);
    expect(asked).toEqual([]);
  });
});

describe('createSupabaseUserLookup', () => {
  it('belirteci /auth/v1/user ile doğrular', async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const lookup = createSupabaseUserLookup({
      supabaseUrl: 'https://ornek.supabase.co',
      anonKey: 'anon',
      fetch: async (url, init) => {
        seen.push({ url, headers: init.headers as Record<string, string> });
        const token = (init.headers as Record<string, string>).Authorization;
        if (token === 'Bearer gecerli') {
          return new Response(JSON.stringify({ id: 'u-sahip', email: OWNER }), { status: 200 });
        }
        if (token === 'Bearer hata') {
          return new Response('', { status: 500 });
        }
        return new Response('', { status: 401 });
      },
    });
    expect(await lookup('gecerli')).toEqual({ id: 'u-sahip', email: OWNER });
    expect(seen[0]).toEqual({
      url: 'https://ornek.supabase.co/auth/v1/user',
      headers: { apikey: 'anon', Authorization: 'Bearer gecerli' },
    });
    expect(await lookup('sahte')).toBeNull();
    await expect(lookup('hata')).rejects.toThrow();
  });
});

describe('sunucu simülasyonu (AI_ENGINE=mock)', () => {
  it('ayırıcılardan böler, adı geçen tek kategoriyi seçer', () => {
    expect(
      mockRun({
        inputId: 'x',
        rawText: 'market listesi yaz; iş raporu. ev temizliği',
        categories: [
          { id: 'm', name: 'Market' },
          { id: 'i', name: 'İş' },
        ],
      }),
    ).toEqual({
      kind: 'ok',
      output: {
        notes: [
          { text: 'Market listesi yaz', categoryId: 'm' },
          { text: 'İş raporu', categoryId: 'i' },
          { text: 'Ev temizliği', categoryId: null },
        ],
      },
    });
  });
});
