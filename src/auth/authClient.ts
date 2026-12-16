/**
 * Tek izinli hesapla giriş: Supabase Auth, e-posta ile tek kullanımlık kod (ADR-009, ADR-016).
 *
 * Bağımlılık eklememek için Supabase Auth'un REST uçları doğrudan `fetch` ile çağrılır:
 * - `POST /auth/v1/otp` (`create_user: false`): yalnız var olan hesaba kod gönderir; buradan yeni
 *   hesap açılamaz. Sunucuda da kayıt kapalıdır ve Edge Function e-postayı izinli listeyle denetler.
 * - `POST /auth/v1/verify`: kodu doğrular, oturum döner.
 * - `POST /auth/v1/token?grant_type=refresh_token`: süresi dolan erişim belirtecini yeniler.
 *
 * Oturum cihazın güvenli deposunda tutulur (`SessionStore`); belirteçler loglanmaz.
 */

export type Session = {
  accessToken: string;
  refreshToken: string;
  /** Erişim belirtecinin bitiş zamanı (epoch ms). */
  expiresAt: number;
  email: string;
};

export interface SessionStore {
  load(): Promise<Session | null>;
  save(session: Session): Promise<void>;
  clear(): Promise<void>;
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export type AuthClientDeps = {
  supabaseUrl: string;
  anonKey: string;
  store: SessionStore;
  fetch?: FetchLike;
  now?: () => number;
  /** Oturum açıldı/kapandı bildirimi (ekranları ve işleme kuyruğunu günceller). */
  onChange?: (session: Session | null) => void;
};

/** Kullanıcıya gösterilebilir hata; teknik ayrıntı (belirteç, sunucu yanıtı) içermez. */
export class AuthError extends Error {
  constructor(
    readonly code: 'invalid_email' | 'invalid_code' | 'not_allowed' | 'rate_limited' | 'network' | 'server',
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/** Yenileme için belirtecin bitişinden bu kadar önce davranılır. */
const REFRESH_MARGIN_MS = 60_000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  return { accessToken: access_token, refreshToken: refresh_token, expiresAt, email };
}

export type AuthClient = {
  /** Kayıtlı oturumu yükler (uygulama açılışında). */
  init(): Promise<Session | null>;
  getSession(): Session | null;
  requestCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<Session>;
  /**
   * Geçerli erişim belirteci; gerekirse yeniler. Oturum yoksa veya yenileme reddedilirse null
   * (oturum silinir). Ağ hatasında fırlatır (oturum korunur).
   */
  getAccessToken(options?: { forceRefresh?: boolean }): Promise<string | null>;
  signOut(): Promise<void>;
};

export function createAuthClient(deps: AuthClientDeps): AuthClient {
  const doFetch: FetchLike = deps.fetch ?? ((url, init) => fetch(url, init));
  const now = deps.now ?? (() => Date.now());
  const base = `${deps.supabaseUrl}/auth/v1`;
  let session: Session | null = null;
  let refreshing: Promise<string | null> | null = null;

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

  return {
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

    async requestCode(rawEmail) {
      const email = normalizeEmail(rawEmail);
      if (!EMAIL_PATTERN.test(email)) {
        throw new AuthError('invalid_email', 'Geçerli bir e-posta adresi girin.');
      }
      const response = await post('/otp', { email, create_user: false });
      if (response.status === 429) {
        throw new AuthError('rate_limited', 'Çok sık kod istendi. Biraz bekleyip tekrar deneyin.');
      }
      if (response.status >= 500) {
        throw new AuthError('server', 'Sunucu şu an yanıt vermiyor. Daha sonra tekrar deneyin.');
      }
      if (!response.ok) {
        // Kayıt kapalı: bilinmeyen e-postaya kod gönderilmez.
        throw new AuthError('not_allowed', 'Bu e-posta ile giriş yapılamaz.');
      }
    },

    async verifyCode(rawEmail, rawCode) {
      const email = normalizeEmail(rawEmail);
      const code = rawCode.replace(/\s+/g, '');
      if (!/^\d{6,10}$/.test(code)) {
        throw new AuthError('invalid_code', 'E-postadaki kodu girin.');
      }
      const response = await post('/verify', { type: 'email', email, token: code });
      if (response.status === 429) {
        throw new AuthError('rate_limited', 'Çok fazla deneme. Biraz bekleyip tekrar deneyin.');
      }
      if (response.status >= 500) {
        throw new AuthError('server', 'Sunucu şu an yanıt vermiyor. Daha sonra tekrar deneyin.');
      }
      if (!response.ok) {
        throw new AuthError('invalid_code', 'Kod hatalı veya süresi dolmuş.');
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
  };
}
