/**
 * @jest-environment node
 */
import { createAuthClient, type Session, type SessionStore } from '../authClient';
import { readBackendConfig } from '../config';

// Sentetik değerler; gerçek hesap veya belirteç değildir.
const URL = 'https://ornek.supabase.co';
const NOW = 1_800_000_000_000;

type Call = { url: string; init: RequestInit; body: unknown };

function fakeFetch(responder: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetch = async (url: string, init: RequestInit) => {
    const call = { url, init, body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    return responder(call);
  };
  return { fetch, calls };
}

function jsonResponse(status: number, body: unknown = {}) {
  return new Response(JSON.stringify(body), { status });
}

function memoryStore(initial: Session | null = null) {
  let value = initial;
  const store: SessionStore & { value: () => Session | null } = {
    load: async () => value,
    save: async (s) => {
      value = s;
    },
    clear: async () => {
      value = null;
    },
    value: () => value,
  };
  return store;
}

const session: Session = {
  accessToken: 'erisim-1',
  refreshToken: 'yenile-1',
  expiresAt: NOW + 3600_000,
  email: 'sahip@ornek.com',
};

function client(fetch: ReturnType<typeof fakeFetch>['fetch'], store = memoryStore()) {
  return createAuthClient({ supabaseUrl: URL, anonKey: 'anon', store, fetch, now: () => NOW });
}

describe('readBackendConfig', () => {
  it('iki değer de tanımlı ve https ise yapılandırma döner', () => {
    expect(
      readBackendConfig({
        EXPO_PUBLIC_SUPABASE_URL: 'https://ornek.supabase.co/',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: ' anon ',
      }),
    ).toEqual({
      supabaseUrl: 'https://ornek.supabase.co',
      anonKey: 'anon',
      processUrl: 'https://ornek.supabase.co/functions/v1/process-note',
    });
  });

  it('eksik veya https olmayan değerde null (yerel simülasyon)', () => {
    expect(readBackendConfig({})).toBeNull();
    expect(
      readBackendConfig({
        EXPO_PUBLIC_SUPABASE_URL: 'http://ornek.supabase.co',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon',
      }),
    ).toBeNull();
  });
});

describe('authClient', () => {
  // Sentetik parola; gerçek bir hesaba ait değildir.
  const PAROLA = 'ornek-parola-1';

  it('parolayla giriş var olan hesabın oturumunu açar; depoya yazar ve bildirir', async () => {
    const store = memoryStore();
    const changes: (Session | null)[] = [];
    const f = fakeFetch(() =>
      jsonResponse(200, {
        access_token: 'erisim-1',
        refresh_token: 'yenile-1',
        expires_in: 3600,
        user: { email: 'Sahip@Ornek.com' },
      }),
    );
    const auth = createAuthClient({
      supabaseUrl: URL,
      anonKey: 'anon',
      store,
      fetch: f.fetch,
      now: () => NOW,
      onChange: (s) => changes.push(s),
    });
    const result = await auth.signInWithPassword('  Sahip@Ornek.com ', PAROLA);
    expect(f.calls[0].url).toBe(`${URL}/auth/v1/token?grant_type=password`);
    expect(f.calls[0].body).toEqual({ email: 'sahip@ornek.com', password: PAROLA });
    expect((f.calls[0].init.headers as Record<string, string>).apikey).toBe('anon');
    expect(result).toEqual(session);
    expect(store.value()).toEqual(session);
    expect(changes).toEqual([session]);
    expect(auth.getSession()).toEqual(session);
  });

  it('geçersiz e-posta veya boş parolada istek atmaz', async () => {
    const f = fakeFetch(() => jsonResponse(200));
    await expect(client(f.fetch).signInWithPassword('abc', PAROLA)).rejects.toMatchObject({
      code: 'invalid_email',
    });
    await expect(client(f.fetch).signInWithPassword('sahip@ornek.com', '')).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
    expect(f.calls).toHaveLength(0);
  });

  it('hatalı parola veya bilinmeyen hesapta oturum açılmaz; aynı mesaj döner', async () => {
    const store = memoryStore();
    const f = fakeFetch(() => jsonResponse(400, { error: 'invalid_grant' }));
    const auth = client(f.fetch, store);
    await expect(auth.signInWithPassword('sahip@ornek.com', 'yanlis')).rejects.toMatchObject({
      code: 'invalid_credentials',
      message: 'E-posta veya parola hatalı.',
    });
    await expect(auth.signInWithPassword('yabanci@ornek.com', PAROLA)).rejects.toMatchObject({
      code: 'invalid_credentials',
      message: 'E-posta veya parola hatalı.',
    });
    expect(store.value()).toBeNull();
  });

  it('ağ hatası ve hız sınırı ayrı mesajla döner', async () => {
    const down = fakeFetch(() => Promise.reject(new Error('ağ yok')));
    await expect(client(down.fetch).signInWithPassword('sahip@ornek.com', PAROLA)).rejects.toMatchObject({
      code: 'network',
    });
    const limited = fakeFetch(() => jsonResponse(429));
    await expect(
      client(limited.fetch).signInWithPassword('sahip@ornek.com', PAROLA),
    ).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('geçerli belirteç yenilenmeden döner; oturum yoksa null', async () => {
    const f = fakeFetch(() => jsonResponse(500));
    const empty = client(f.fetch);
    await empty.init();
    expect(await empty.getAccessToken()).toBeNull();

    const auth = client(f.fetch, memoryStore(session));
    await auth.init();
    expect(await auth.getAccessToken()).toBe('erisim-1');
    expect(f.calls).toHaveLength(0);
  });

  it('süresi dolmak üzere olan belirteç tek istekle yenilenir', async () => {
    const store = memoryStore({ ...session, expiresAt: NOW + 30_000 });
    const f = fakeFetch(() =>
      jsonResponse(200, {
        access_token: 'erisim-2',
        refresh_token: 'yenile-2',
        expires_at: NOW / 1000 + 3600,
      }),
    );
    const auth = client(f.fetch, store);
    await auth.init();
    const [a, b] = await Promise.all([auth.getAccessToken(), auth.getAccessToken()]);
    expect([a, b]).toEqual(['erisim-2', 'erisim-2']);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe(`${URL}/auth/v1/token?grant_type=refresh_token`);
    expect(f.calls[0].body).toEqual({ refresh_token: 'yenile-1' });
    expect(store.value()).toMatchObject({ refreshToken: 'yenile-2', email: 'sahip@ornek.com' });
  });

  it('yenileme reddedilirse oturum silinir; ağ hatasında oturum korunur', async () => {
    const rejected = memoryStore(session);
    const auth = client(fakeFetch(() => jsonResponse(400)).fetch, rejected);
    await auth.init();
    expect(await auth.getAccessToken({ forceRefresh: true })).toBeNull();
    expect(rejected.value()).toBeNull();
    expect(auth.getSession()).toBeNull();

    const kept = memoryStore(session);
    const offline = client(fakeFetch(() => Promise.reject(new Error('ağ yok'))).fetch, kept);
    await offline.init();
    await expect(offline.getAccessToken({ forceRefresh: true })).rejects.toMatchObject({
      code: 'network',
    });
    expect(kept.value()).toEqual(session);
  });

  it('çıkış yerel oturumu siler; sunucu çağrısı başarısız olsa da', async () => {
    const store = memoryStore(session);
    const f = fakeFetch(() => Promise.reject(new Error('ağ yok')));
    const auth = client(f.fetch, store);
    await auth.init();
    await auth.signOut();
    expect(store.value()).toBeNull();
    expect(f.calls[0].url).toBe(`${URL}/auth/v1/logout`);
  });
});
