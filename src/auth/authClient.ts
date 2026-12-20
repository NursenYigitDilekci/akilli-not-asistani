/**
 * Supabase Auth istemcisi (ADR-009, ADR-016, ADR-020).
 *
 * Bağımlılık eklememek için Supabase Auth'un REST uçları doğrudan `fetch` ile çağrılır:
 * - `POST /token?grant_type=password`: e-posta + parolayla giriş. Hatalı e-posta ile hatalı parola
 *   aynı mesajı verir (hesap varlığı sızdırılmaz).
 * - `POST /token?grant_type=refresh_token`: süresi dolan erişim belirtecini yeniler.
 * - `POST /signup` (BL-09): kayıt yalnız sunucuda açıksa çalışır; varsayılan kapalıdır.
 * - `POST /recover` (BL-09): parola sıfırlama e-postası; yanıt hesabın varlığını söylemez.
 * - `GET /authorize` + `POST /token?grant_type=pkce` (BL-15): Google ile giriş ve e-posta
 *   bağlantılarının dönüşü; tek kullanımlık kod + bu cihazdaki PKCE doğrulayıcısı.
 * - `POST /token?grant_type=id_token` (BL-15): Apple'ın cihazda verdiği kimlik belirteciyle giriş.
 * - `PUT /user` (BL-09): yeni parola.
 *
 * Oturum cihazın güvenli deposunda tutulur (`SessionStore`); belirteçler ve parolalar loglanmaz,
 * parola saklanmaz.
 */
import type { PkcePair } from './pkce';

export type Session = {
  accessToken: string;
  refreshToken: string;
  /** Erişim belirtecinin bitiş zamanı (epoch ms). */
  expiresAt: number;
  email: string;
  /** Supabase kullanıcı kimliği (eşitleme hesabı bağlamak için). Eski kayıtlı oturumlarda yok. */
  userId?: string;
};

export interface SessionStore {
  load(): Promise<Session | null>;
  save(session: Session): Promise<void>;
  clear(): Promise<void>;
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** Tek kullanımlık PKCE doğrulayıcısının cihazdaki geçici deposu. */
export interface VerifierStore {
  save(verifier: string): Promise<void>;
  load(): Promise<string | null>;
  clear(): Promise<void>;
}

export type AuthClientDeps = {
  supabaseUrl: string;
  anonKey: string;
  store: SessionStore;
  /** PKCE gerektiren akışlar için (kayıt onayı, sıfırlama, Google). Verilmezse bu akışlar kapalıdır. */
  pkce?: { createPair: () => Promise<PkcePair>; verifierStore: VerifierStore };
  /** E-posta bağlantılarının ve OAuth'un döneceği uygulama adresi (ör. akillinot://auth-callback). */
  redirectUrl?: string;
  fetch?: FetchLike;
  now?: () => number;
  /** Oturum açıldı/kapandı bildirimi (ekranları ve işleme kuyruğunu günceller). */
  onChange?: (session: Session | null) => void;
};

/** Kullanıcıya gösterilebilir hata; teknik ayrıntı (belirteç, sunucu yanıtı) içermez. */
export class AuthError extends Error {
  constructor(
    readonly code:
      | 'invalid_email'
      | 'invalid_credentials'
      | 'rate_limited'
      | 'network'
      | 'server'
      | 'weak_password'
      | 'signup_disabled'
      | 'user_exists'
      | 'not_signed_in'
      | 'invalid_link'
      | 'unsupported',
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/** Yenileme için belirtecin bitişinden bu kadar önce davranılır. */
const REFRESH_MARGIN_MS = 60_000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Yeni parola için en az uzunluk (Supabase varsayılanı 6; daha güvenli alt sınır). */
export const MIN_PASSWORD_LENGTH = 8;

/** Supabase hata gövdesindeki makine kodu (`error_code` veya eski `code`/`error`). */
export function readErrorCode(body: unknown): string | null {
  if (!isRecordValue(body)) {
    return null;
  }
  for (const key of ['error_code', 'code', 'error']) {
    const value = body[key];
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
  }
  return null;
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type SignUpResult = { kind: 'signed_in'; session: Session } | { kind: 'confirm_email' };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Supabase oturum yanıtını güvenli biçimde okur; beklenmeyen yapıda null. */
export function parseSessionResponse(body: unknown, now: number, fallbackEmail: string): Session | null {
  if (!isRecord(body)) {
    return null;
  }
  const { access_token, refresh_token, expires_in, expires_at, user } = body;
  if (typeof access_token !== 'string' || typeof refresh_token !== 'string') {
    return null;
  }
  let expiresAt: number;
  if (typeof expires_at === 'number') {
    expiresAt = expires_at * 1000;
  } else if (typeof expires_in === 'number') {
    expiresAt = now + expires_in * 1000;
  } else {
    return null;
  }
  const email =
    isRecord(user) && typeof user.email === 'string' ? normalizeEmail(user.email) : fallbackEmail;
  const userId = isRecord(user) && typeof user.id === 'string' ? user.id : undefined;
  return {
    accessToken: access_token,
    refreshToken: refresh_token,
    expiresAt,
    email,
    ...(userId === undefined ? {} : { userId }),
  };
}

export type AuthClient = {
  /** Kayıtlı oturumu yükler (uygulama açılışında). */
  init(): Promise<Session | null>;
  getSession(): Session | null;
  signInWithPassword(email: string, password: string): Promise<Session>;
  /**
   * Geçerli erişim belirteci; gerekirse yeniler. Oturum yoksa veya yenileme reddedilirse null
   * (oturum silinir). Ağ hatasında fırlatır (oturum korunur).
   */
  getAccessToken(options?: { forceRefresh?: boolean }): Promise<string | null>;
  signOut(): Promise<void>;
  /** Yeni hesap (BL-09). Sunucu e-posta onayı istiyorsa `confirm_email`. */
  signUp(email: string, password: string): Promise<SignUpResult>;
  /** Parola sıfırlama e-postası ister. Hesap yoksa da aynı sonuç (varlık sızdırılmaz). */
  requestPasswordReset(email: string): Promise<void>;
  /** Google ile giriş için tarayıcıda açılacak adres; PKCE doğrulayıcısını saklar (BL-15). */
  oauthUrl(provider: 'google'): Promise<string>;
  /** E-posta bağlantısından veya OAuth'tan dönen tek kullanımlık kodu oturuma çevirir. */
  exchangeCode(code: string): Promise<Session>;
  /** Apple'ın cihazda verdiği kimlik belirteciyle giriş (BL-15). `nonce` ham (özetlenmemiş) değerdir. */
  signInWithIdToken(provider: 'apple', idToken: string, nonce: string): Promise<Session>;
  /** Oturumdaki hesabın parolasını değiştirir (sıfırlama bağlantısından sonra). */
  updatePassword(password: string): Promise<void>;
  /**
   * Hesabı sunucuda kalıcı siler (BL-09; Edge Function `delete-account`). Başarılıysa yerel oturum
   * kapanır. Cihazdaki notları silmek ayrı bir karardır (uygulama sorar).
   */
  deleteAccount(): Promise<void>;
};

export function createAuthClient(deps: AuthClientDeps): AuthClient {
  const doFetch: FetchLike = deps.fetch ?? ((url, init) => fetch(url, init));
  const now = deps.now ?? (() => Date.now());
  const base = `${deps.supabaseUrl}/auth/v1`;
  let session: Session | null = null;
  let refreshing: Promise<string | null> | null = null;
  // Aynı kod iki yoldan (tarayıcı sonucu ve derin bağlantı) gelebilir; tek değişim yapılır.
  const exchanging = new Map<string, Promise<Session>>();

  function headers(extra: Record<string, string> = {}): Record<string, string> {
    return { apikey: deps.anonKey, 'Content-Type': 'application/json', ...extra };
  }

  async function post(path: string, body: unknown): Promise<Response> {
    try {
      return await doFetch(`${base}${path}`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(body),
      });
    } catch {
      throw new AuthError('network', 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.');
    }
  }

  async function setSession(next: Session | null) {
    session = next;
    if (next === null) {
      await deps.store.clear();
    } else {
      await deps.store.save(next);
    }
    deps.onChange?.(next);
  }

  /** E-posta bağlantısı/OAuth dönüşünde hangi akışın bittiğini ekrana söyler. */
  function withFlow(url: string, flow: 'signup' | 'recovery' | 'oauth'): string {
    return `${url}${url.includes('?') ? '&' : '?'}flow=${flow}`;
  }

  function redirectQuery(flow: 'signup' | 'recovery'): string {
    return deps.redirectUrl === undefined
      ? ''
      : `?redirect_to=${encodeURIComponent(withFlow(deps.redirectUrl, flow))}`;
  }

  /** Yeni PKCE çifti üretir, doğrulayıcıyı saklar ve istek alanlarını döner. */
  async function beginPkce(): Promise<{ code_challenge: string; code_challenge_method: 's256' }> {
    if (deps.pkce === undefined) {
      throw new AuthError('unsupported', 'Bu sürümde bu işlem desteklenmiyor.');
    }
    const pair = await deps.pkce.createPair();
    await deps.pkce.verifierStore.save(pair.verifier);
    return { code_challenge: pair.challenge, code_challenge_method: 's256' };
  }

  async function throwForResponse(
    response: Response,
    context: 'signup' | 'signin' | 'password',
  ): Promise<never> {
    if (response.status === 429) {
      throw new AuthError('rate_limited', 'Çok fazla istek. Birkaç dakika sonra tekrar deneyin.');
    }
    if (response.status >= 500) {
      throw new AuthError('server', 'Sunucu şu an yanıt vermiyor. Daha sonra tekrar deneyin.');
    }
    const code = readErrorCode(await response.json().catch(() => null));
    if (code === 'weak_password') {
      throw new AuthError('weak_password', 'Parola çok zayıf. Daha uzun ve tahmin edilmesi zor bir parola seçin.');
    }
    if (code === 'signup_disabled' || code === 'email_provider_disabled') {
      throw new AuthError('signup_disabled', 'Yeni hesap açma şu an kapalı.');
    }
    if (code === 'user_already_exists' || code === 'email_exists') {
      throw new AuthError('user_exists', 'Bu e-postayla zaten bir hesap var. Giriş yapın veya parolanızı sıfırlayın.');
    }
    if (code === 'email_address_invalid' || code === 'validation_failed') {
      throw new AuthError('invalid_email', 'Geçerli bir e-posta adresi girin.');
    }
    if (code === 'same_password') {
      throw new AuthError('weak_password', 'Yeni parola eskisinden farklı olmalı.');
    }
    if (context === 'signin') {
      throw new AuthError('invalid_credentials', 'Giriş yapılamadı. Tekrar deneyin.');
    }
    throw new AuthError('server', 'İşlem tamamlanamadı. Daha sonra tekrar deneyin.');
  }

  async function exchangeOnce(code: string): Promise<Session> {
    if (deps.pkce === undefined) {
      throw new AuthError('unsupported', 'Bu sürümde bağlantıyla giriş desteklenmiyor.');
    }
    const verifier = await deps.pkce.verifierStore.load();
    if (verifier === null || code.length === 0) {
      throw new AuthError(
        'invalid_link',
        'Bağlantı bu cihazda başlatılmamış veya süresi dolmuş. İşlemi uygulamadan yeniden başlatın.',
      );
    }
    const response = await post('/token?grant_type=pkce', {
      auth_code: code,
      code_verifier: verifier,
    });
    if (response.status === 429) {
      throw new AuthError('rate_limited', 'Çok fazla deneme. Biraz bekleyip tekrar deneyin.');
    }
    if (response.status >= 500) {
      throw new AuthError('server', 'Sunucu şu an yanıt vermiyor. Daha sonra tekrar deneyin.');
    }
    if (!response.ok) {
      throw new AuthError(
        'invalid_link',
        'Bağlantı geçersiz veya kullanılmış. İşlemi uygulamadan yeniden başlatın.',
      );
    }
    const next = parseSessionResponse(await response.json().catch(() => null), now(), '');
    if (next === null) {
      throw new AuthError('server', 'Sunucu yanıtı anlaşılamadı.');
    }
    await deps.pkce.verifierStore.clear();
    await setSession(next);
    return next;
  }

  async function refresh(current: Session): Promise<string | null> {
    let response: Response;
    try {
      response = await doFetch(`${base}/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ refresh_token: current.refreshToken }),
      });
    } catch {
      throw new AuthError('network', 'Sunucuya ulaşılamadı.');
    }
    if (response.status >= 500 || response.status === 429) {
      throw new AuthError('server', 'Oturum yenilenemedi; daha sonra tekrar denenecek.');
    }
    if (!response.ok) {
      // Yenileme belirteci geçersiz/iptal: yeniden giriş gerekir.
      await setSession(null);
      return null;
    }
    const next = parseSessionResponse(await response.json().catch(() => null), now(), current.email);
    if (next === null) {
      throw new AuthError('server', 'Sunucu yanıtı anlaşılamadı.');
    }
    await setSession(next);
    return next.accessToken;
  }

  const api: AuthClient = {
    async init() {
      try {
        session = await deps.store.load();
      } catch {
        session = null;
      }
      deps.onChange?.(session);
      return session;
    },

    getSession: () => session,

    async signInWithPassword(rawEmail, password) {
      const email = normalizeEmail(rawEmail);
      if (!EMAIL_PATTERN.test(email)) {
        throw new AuthError('invalid_email', 'Geçerli bir e-posta adresi girin.');
      }
      if (password.length === 0) {
        throw new AuthError('invalid_credentials', 'Parolanızı girin.');
      }
      const response = await post('/token?grant_type=password', { email, password });
      if (response.status === 429) {
        throw new AuthError('rate_limited', 'Çok fazla deneme. Biraz bekleyip tekrar deneyin.');
      }
      if (response.status >= 500) {
        throw new AuthError('server', 'Sunucu şu an yanıt vermiyor. Daha sonra tekrar deneyin.');
      }
      if (!response.ok) {
        throw new AuthError('invalid_credentials', 'E-posta veya parola hatalı.');
      }
      const next = parseSessionResponse(await response.json().catch(() => null), now(), email);
      if (next === null) {
        throw new AuthError('server', 'Sunucu yanıtı anlaşılamadı.');
      }
      await setSession(next);
      return next;
    },

    async getAccessToken(options = {}) {
      const current = session;
      if (current === null) {
        return null;
      }
      if (!options.forceRefresh && current.expiresAt - REFRESH_MARGIN_MS > now()) {
        return current.accessToken;
      }
      // Aynı anda gelen yenileme istekleri tek isteğe bağlanır.
      if (refreshing === null) {
        refreshing = refresh(current).finally(() => {
          refreshing = null;
        });
      }
      return refreshing;
    },

    async signOut() {
      const current = session;
      await setSession(null);
      if (current !== null) {
        // Sunucudaki oturumu da kapatmaya çalış; başarısızlık yerel çıkışı engellemez.
        try {
          await doFetch(`${base}/logout`, {
            method: 'POST',
            headers: headers({ Authorization: `Bearer ${current.accessToken}` }),
          });
        } catch {
          // yok sayılır
        }
      }
    },

    async signUp(rawEmail, password) {
      const email = normalizeEmail(rawEmail);
      if (!EMAIL_PATTERN.test(email)) {
        throw new AuthError('invalid_email', 'Geçerli bir e-posta adresi girin.');
      }
      if (password.length < MIN_PASSWORD_LENGTH) {
        throw new AuthError(
          'weak_password',
          `Parola en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`,
        );
      }
      const challenge = await beginPkce();
      const response = await post(`/signup${redirectQuery('signup')}`, {
        email,
        password,
        ...challenge,
      });
      if (!response.ok) {
        await throwForResponse(response, 'signup');
      }
      const body: unknown = await response.json().catch(() => null);
      const next = parseSessionResponse(body, now(), email);
      if (next !== null) {
        await deps.pkce?.verifierStore.clear();
        await setSession(next);
        return { kind: 'signed_in', session: next };
      }
      return { kind: 'confirm_email' };
    },

    async requestPasswordReset(rawEmail) {
      const email = normalizeEmail(rawEmail);
      if (!EMAIL_PATTERN.test(email)) {
        throw new AuthError('invalid_email', 'Geçerli bir e-posta adresi girin.');
      }
      const challenge = await beginPkce();
      const response = await post(`/recover${redirectQuery('recovery')}`, { email, ...challenge });
      if (response.status === 429) {
        throw new AuthError('rate_limited', 'Çok fazla istek. Birkaç dakika sonra tekrar deneyin.');
      }
      if (response.status >= 500) {
        throw new AuthError('server', 'Sunucu şu an yanıt vermiyor. Daha sonra tekrar deneyin.');
      }
      // 4xx dahil diğer yanıtlar kullanıcıya aynı görünür: hesabın varlığı sızdırılmaz.
    },

    async oauthUrl(provider) {
      const challenge = await beginPkce();
      const params = [
        `provider=${encodeURIComponent(provider)}`,
        `code_challenge=${encodeURIComponent(challenge.code_challenge)}`,
        'code_challenge_method=s256',
      ];
      if (deps.redirectUrl !== undefined) {
        params.push(`redirect_to=${encodeURIComponent(withFlow(deps.redirectUrl, 'oauth'))}`);
      }
      return `${base}/authorize?${params.join('&')}`;
    },

    exchangeCode(code) {
      const running = exchanging.get(code);
      if (running !== undefined) {
        return running;
      }
      // Başarılı değişim saklanır: aynı kodla gelen ikinci çağrı aynı oturumu alır. Hata olursa
      // kayıt silinir (kullanıcı yeniden deneyebilir).
      const task = exchangeOnce(code).catch((error: unknown) => {
        exchanging.delete(code);
        throw error;
      });
      exchanging.set(code, task);
      return task;
    },

    async signInWithIdToken(provider, idToken, nonce) {
      const response = await post('/token?grant_type=id_token', {
        provider,
        id_token: idToken,
        nonce,
      });
      if (response.status === 429) {
        throw new AuthError('rate_limited', 'Çok fazla deneme. Biraz bekleyip tekrar deneyin.');
      }
      if (response.status >= 500) {
        throw new AuthError('server', 'Sunucu şu an yanıt vermiyor. Daha sonra tekrar deneyin.');
      }
      if (!response.ok) {
        await throwForResponse(response, 'signin');
      }
      const next = parseSessionResponse(await response.json().catch(() => null), now(), '');
      if (next === null) {
        throw new AuthError('server', 'Sunucu yanıtı anlaşılamadı.');
      }
      await setSession(next);
      return next;
    },

    async updatePassword(password) {
      if (password.length < MIN_PASSWORD_LENGTH) {
        throw new AuthError(
          'weak_password',
          `Parola en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`,
        );
      }
      const token = await api.getAccessToken();
      if (token === null) {
        throw new AuthError('not_signed_in', 'Oturum yok. Bağlantıyı yeniden isteyin.');
      }
      let response: Response;
      try {
        response = await doFetch(`${base}/user`, {
          method: 'PUT',
          headers: headers({ Authorization: `Bearer ${token}` }),
          body: JSON.stringify({ password }),
        });
      } catch {
        throw new AuthError('network', 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.');
      }
      if (!response.ok) {
        await throwForResponse(response, 'password');
      }
    },

    async deleteAccount() {
      const token = await api.getAccessToken();
      if (token === null) {
        throw new AuthError('not_signed_in', 'Hesabı silmek için önce giriş yapın.');
      }
      let response: Response;
      try {
        response = await doFetch(`${deps.supabaseUrl}/functions/v1/delete-account`, {
          method: 'POST',
          headers: headers({ Authorization: `Bearer ${token}` }),
          body: '{}',
        });
      } catch {
        throw new AuthError('network', 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.');
      }
      if (response.status === 401) {
        throw new AuthError('not_signed_in', 'Oturum süresi doldu. Yeniden giriş yapıp tekrar deneyin.');
      }
      if (!response.ok) {
        throw new AuthError('server', 'Hesap silinemedi. Daha sonra tekrar deneyin.');
      }
      await setSession(null);
    },
  };
  return api;
}
