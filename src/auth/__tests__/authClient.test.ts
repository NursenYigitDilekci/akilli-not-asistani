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
      features: { signup: false, google: false, apple: false },
    });
  });

  it('giriş seçenekleri bayraklarla açılır', () => {
    expect(
      readBackendConfig({
        EXPO_PUBLIC_SUPABASE_URL: 'https://ornek.supabase.co',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon',
        EXPO_PUBLIC_AUTH_SIGNUP: '1',
        EXPO_PUBLIC_AUTH_GOOGLE: 'true',
        EXPO_PUBLIC_AUTH_APPLE: '0',
      })?.features,
    ).toEqual({ signup: true, google: true, apple: false });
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

describe('kayıt, sıfırlama, PKCE ve hesap silme (BL-09, BL-15)', () => {
  function pkceClient(
    fetch: ReturnType<typeof fakeFetch>['fetch'],
    store = memoryStore(),
    verifier: { value: string | null } = { value: null },
  ) {
    let n = 0;
    return {
      verifier,
      auth: createAuthClient({
        supabaseUrl: URL,
        anonKey: 'anon',
        store,
        fetch,
        now: () => NOW,
        redirectUrl: 'akillinot://auth-callback',
        pkce: {
          createPair: async () => ({ verifier: `dogrulayici-${++n}`, challenge: `meydan-${n}` }),
          verifierStore: {
            save: async (v) => {
              verifier.value = v;
            },
            load: async () => verifier.value,
            clear: async () => {
              verifier.value = null;
            },
          },
        },
      }),
    };
  }

  const sessionBody = {
    access_token: 'yeni-erisim',
    refresh_token: 'yeni-yenile',
    expires_in: 3600,
    user: { id: 'u-1', email: 'Yeni@Ornek.com' },
  };

  it('kayıt: PKCE meydan okuması ve dönüş adresiyle; onay gerekiyorsa oturum açılmaz', async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse(200, { id: 'u-1', email: 'a@ornek.com' }));
    const { auth, verifier } = pkceClient(fetch);
    await expect(auth.signUp('a@ornek.com', 'uzunparola1')).resolves.toEqual({ kind: 'confirm_email' });
    expect(calls[0].url).toBe(
      `${URL}/auth/v1/signup?redirect_to=${encodeURIComponent('akillinot://auth-callback?flow=signup')}`,
    );
    expect(calls[0].body).toEqual({
      email: 'a@ornek.com',
      password: 'uzunparola1',
      code_challenge: 'meydan-1',
      code_challenge_method: 's256',
    });
    expect(verifier.value).toBe('dogrulayici-1');
    expect(auth.getSession()).toBeNull();
  });

  it('kayıt: sunucu onay istemiyorsa oturum açılır ve kullanıcı kimliği saklanır', async () => {
    const { fetch } = fakeFetch(() => jsonResponse(200, sessionBody));
    const store = memoryStore();
    const { auth } = pkceClient(fetch, store);
    const result = await auth.signUp('yeni@ornek.com', 'uzunparola1');
    expect(result.kind).toBe('signed_in');
    expect(store.value()).toMatchObject({ email: 'yeni@ornek.com', userId: 'u-1' });
  });

  it.each([
    ['kısa parola (istemcide)', 200, {}, 'kisa', 'weak_password'],
    ['kayıt kapalı', 422, { error_code: 'signup_disabled' }, 'uzunparola1', 'signup_disabled'],
    ['hesap var', 422, { error_code: 'user_already_exists' }, 'uzunparola1', 'user_exists'],
    ['zayıf parola (sunucu)', 422, { error_code: 'weak_password' }, 'uzunparola1', 'weak_password'],
    ['hız sınırı', 429, {}, 'uzunparola1', 'rate_limited'],
  ])('kayıt hatası: %s', async (_name, status, body, password, code) => {
    const { fetch } = fakeFetch(() => jsonResponse(status, body));
    const { auth } = pkceClient(fetch);
    await expect(auth.signUp('a@ornek.com', password)).rejects.toMatchObject({ code });
  });

  it('sıfırlama: 4xx yanıt da başarı gibi görünür (hesap varlığı sızmaz); 5xx hata', async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse(400, { error_code: 'user_not_found' }));
    const { auth } = pkceClient(fetch);
    await expect(auth.requestPasswordReset('yok@ornek.com')).resolves.toBeUndefined();
    expect(calls[0].url).toContain('/auth/v1/recover?redirect_to=');
    expect(calls[0].url).toContain(encodeURIComponent('flow=recovery'));
    const failing = pkceClient(fakeFetch(() => jsonResponse(503)).fetch).auth;
    await expect(failing.requestPasswordReset('a@ornek.com')).rejects.toMatchObject({ code: 'server' });
  });

  it('kod değişimi: saklanan doğrulayıcıyla oturum açar ve doğrulayıcıyı siler', async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse(200, sessionBody));
    const { auth, verifier } = pkceClient(fetch, memoryStore(), { value: 'dogrulayici-x' });
    const next = await auth.exchangeCode('kod-1');
    expect(calls[0].url).toBe(`${URL}/auth/v1/token?grant_type=pkce`);
    expect(calls[0].body).toEqual({ auth_code: 'kod-1', code_verifier: 'dogrulayici-x' });
    expect(next).toMatchObject({ email: 'yeni@ornek.com', userId: 'u-1' });
    expect(verifier.value).toBeNull();
  });

  it('kod değişimi: doğrulayıcı yoksa (başka cihaz) veya kod geçersizse anlaşılır hata', async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse(400));
    const noVerifier = pkceClient(fetch).auth;
    await expect(noVerifier.exchangeCode('kod')).rejects.toMatchObject({ code: 'invalid_link' });
    expect(calls).toHaveLength(0);
    const bad = pkceClient(fetch, memoryStore(), { value: 'v' }).auth;
    await expect(bad.exchangeCode('kod')).rejects.toMatchObject({ code: 'invalid_link' });
  });

  it('Google adresi: sağlayıcı, meydan okuma ve dönüş adresi', async () => {
    const { auth, verifier } = pkceClient(fakeFetch(() => jsonResponse(200)).fetch);
    const url = await auth.oauthUrl('google');
    expect(url).toBe(
      `${URL}/auth/v1/authorize?provider=google&code_challenge=meydan-1&code_challenge_method=s256&redirect_to=${encodeURIComponent('akillinot://auth-callback?flow=oauth')}`,
    );
    expect(verifier.value).toBe('dogrulayici-1');
  });

  it('Apple kimlik belirteciyle giriş', async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse(200, sessionBody));
    const { auth } = pkceClient(fetch);
    await auth.signInWithIdToken('apple', 'apple-jwt', 'ham-nonce');
    expect(calls[0].url).toBe(`${URL}/auth/v1/token?grant_type=id_token`);
    expect(calls[0].body).toEqual({ provider: 'apple', id_token: 'apple-jwt', nonce: 'ham-nonce' });
    expect(auth.getSession()?.userId).toBe('u-1');
  });

  it('parola değiştirme: oturum belirteciyle PUT /user', async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse(200, {}));
    const auth = pkceClient(fetch, memoryStore(session)).auth;
    await auth.init();
    await auth.updatePassword('yeniparola1');
    expect(calls[0].url).toBe(`${URL}/auth/v1/user`);
    expect(calls[0].init.method).toBe('PUT');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer erisim-1');
    await expect(auth.updatePassword('kisa')).rejects.toMatchObject({ code: 'weak_password' });
  });

  it('hesap silme: fonksiyon başarılıysa yerel oturum kapanır; hata olursa oturum kalır', async () => {
    const ok = fakeFetch(() => jsonResponse(200, { deleted: true }));
    const store = memoryStore(session);
    const auth = pkceClient(ok.fetch, store).auth;
    await auth.init();
    await auth.deleteAccount();
    expect(ok.calls[0].url).toBe(`${URL}/functions/v1/delete-account`);
    expect(store.value()).toBeNull();

    const failing = fakeFetch(() => jsonResponse(502));
    const store2 = memoryStore(session);
    const auth2 = pkceClient(failing.fetch, store2).auth;
    await auth2.init();
    await expect(auth2.deleteAccount()).rejects.toMatchObject({ code: 'server' });
    expect(store2.value()).not.toBeNull();
  });

  it('oturumsuz silme/parola değişimi istek atmaz', async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse(200));
    const auth = pkceClient(fetch).auth;
    await expect(auth.deleteAccount()).rejects.toMatchObject({ code: 'not_signed_in' });
    await expect(auth.updatePassword('yeniparola1')).rejects.toMatchObject({ code: 'not_signed_in' });
    expect(calls).toHaveLength(0);
  });
});

describe('aynı kodun iki kez gelmesi', () => {
  it('tek değişim isteği yapılır, iki çağrı aynı oturumu alır', async () => {
    const { fetch, calls } = fakeFetch(() =>
      jsonResponse(200, { access_token: 'a', refresh_token: 'r', expires_in: 60, user: { id: 'u' } }),
    );
    let verifier: string | null = 'v';
    const auth = createAuthClient({
      supabaseUrl: URL,
      anonKey: 'anon',
      store: memoryStore(),
      fetch,
      now: () => NOW,
      pkce: {
        createPair: async () => ({ verifier: 'v', challenge: 'c' }),
        verifierStore: {
          save: async (v) => {
            verifier = v;
          },
          load: async () => verifier,
          clear: async () => {
            verifier = null;
          },
        },
      },
    });
    const [a, b] = await Promise.all([auth.exchangeCode('k'), auth.exchangeCode('k')]);
    expect(a).toBe(b);
    expect(calls).toHaveLength(1);
  });
});
