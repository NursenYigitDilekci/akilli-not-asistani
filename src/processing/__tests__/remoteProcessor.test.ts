/**
 * @jest-environment node
 */
import { ProcessorAuthError, type ProcessRequest } from '../processor';
import { createRemoteProcessor, RemoteServiceError } from '../remoteProcessor';

// Sentetik örnek; gerçek kullanıcı notu değildir.
const request: ProcessRequest = {
  inputId: 'in-1',
  rawText: 'Süt al, yarın toplantı var',
  categories: [
    { id: 'm', name: 'Market' },
    { id: 'i', name: 'İş' },
  ],
};

type Call = { url: string; headers: Record<string, string>; body: unknown };

function setup(statuses: { status: number; body?: unknown }[], tokens: (string | null)[] = ['t1', 't2']) {
  const calls: Call[] = [];
  const tokenCalls: ({ forceRefresh?: boolean } | undefined)[] = [];
  const engines: string[] = [];
  let i = 0;
  const processor = createRemoteProcessor({
    processUrl: 'https://ornek.supabase.co/functions/v1/process-note',
    anonKey: 'anon',
    getAccessToken: async (options) => {
      tokenCalls.push(options);
      return tokens[Math.min(tokenCalls.length - 1, tokens.length - 1)];
    },
    onEngine: (engine) => engines.push(engine),
    fetch: async (url, init) => {
      calls.push({
        url,
        headers: init.headers as Record<string, string>,
        body: JSON.parse(String(init.body)),
      });
      const next = statuses[Math.min(i++, statuses.length - 1)];
      return new Response(
        next.body === undefined ? '{}' : typeof next.body === 'string' ? next.body : JSON.stringify(next.body),
        { status: next.status },
      );
    },
  });
  return { processor, calls, tokenCalls, engines };
}

describe('remoteProcessor', () => {
  it('internet ve giriş gerektirir, «remote» türündedir', () => {
    const { processor } = setup([{ status: 200 }]);
    expect(processor).toMatchObject({ kind: 'remote', requiresNetwork: true, requiresSignIn: true });
  });

  it('yalnız gerekli alanları oturum belirteciyle gönderir; yanıtı ve motoru döner', async () => {
    const body = { notes: [{ text: 'Süt al', categoryId: 'm' }], engine: 'claude' };
    const { processor, calls, engines } = setup([{ status: 200, body }]);
    const extra = { ...request, categories: [{ id: 'm', name: 'Market', isInbox: false }] };
    await expect(processor.process(extra as ProcessRequest)).resolves.toEqual(body);
    expect(calls[0].headers.Authorization).toBe('Bearer t1');
    expect(calls[0].headers.apikey).toBe('anon');
    expect(calls[0].body).toEqual({
      inputId: 'in-1',
      rawText: 'Süt al, yarın toplantı var',
      categories: [{ id: 'm', name: 'Market' }],
    });
    expect(engines).toEqual(['claude']);
  });

  it('bugünün tarihini ve düzeltme örneklerini yalnız gerekli alanlarla gönderir (ADR-018, BL-08)', async () => {
    const { processor, calls } = setup([{ status: 200, body: { notes: [] } }]);
    const examples = [{ text: 'Vitamin al', categoryId: 'm', noteId: 'gizli' }];
    await processor.process({ ...request, today: '2026-12-20', examples } as ProcessRequest);
    expect(calls[0].body).toMatchObject({
      today: '2026-12-20',
      examples: [{ text: 'Vitamin al', categoryId: 'm' }],
    });
    expect((calls[0].body as { examples: object[] }).examples[0]).not.toHaveProperty('noteId');
  });

  it('oturum yoksa istek atmadan signed_out', async () => {
    const { processor, calls } = setup([{ status: 200 }], [null]);
    await expect(processor.process(request)).rejects.toEqual(new ProcessorAuthError('signed_out'));
    expect(calls).toHaveLength(0);
  });

  it('401 sonrası belirteci yenileyip bir kez tekrar dener', async () => {
    const { processor, calls, tokenCalls } = setup([
      { status: 401 },
      { status: 200, body: { notes: [], engine: 'mock' } },
    ]);
    await processor.process(request);
    expect(tokenCalls).toEqual([undefined, { forceRefresh: true }]);
    expect(calls.map((c) => c.headers.Authorization)).toEqual(['Bearer t1', 'Bearer t2']);
  });

  it('yenilemeden sonra da 401 veya yenileme yoksa signed_out', async () => {
    await expect(setup([{ status: 401 }]).processor.process(request)).rejects.toMatchObject({
      reason: 'signed_out',
    });
    await expect(
      setup([{ status: 401 }], ['t1', null]).processor.process(request),
    ).rejects.toMatchObject({ reason: 'signed_out' });
  });

  it('403 izinsiz hesap: forbidden', async () => {
    await expect(setup([{ status: 403 }]).processor.process(request)).rejects.toMatchObject({
      reason: 'forbidden',
    });
  });

  it.each([400, 413, 422])('%i işlenemez: null döner (bozuk yanıt, tekrar denenmez)', async (status) => {
    await expect(setup([{ status }]).processor.process(request)).resolves.toBeNull();
  });

  it('JSON olmayan 200 yanıtı null döner', async () => {
    await expect(setup([{ status: 200, body: 'html' }]).processor.process(request)).resolves.toBeNull();
  });

  it.each([429, 500, 502, 503])('%i geçici hata: fırlatır (artan beklemeyle tekrar)', async (status) => {
    await expect(setup([{ status }]).processor.process(request)).rejects.toBeInstanceOf(
      RemoteServiceError,
    );
  });

  it('429 daily_quota → kota engeli (deneme sayılmaz); diğer 429 tekrar denenir', async () => {
    const quota = setup([{ status: 429, body: { error: 'daily_quota' } }]);
    await expect(quota.processor.process(request)).rejects.toEqual(new ProcessorAuthError('quota'));
    const burst = setup([{ status: 429, body: { error: 'rate_limited' } }]);
    await expect(burst.processor.process(request)).rejects.toBeInstanceOf(RemoteServiceError);
    const odd = setup([{ status: 429, body: 'bozuk' }]);
    await expect(odd.processor.process(request)).rejects.toBeInstanceOf(RemoteServiceError);
  });
});
