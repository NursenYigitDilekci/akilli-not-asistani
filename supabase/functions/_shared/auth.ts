/**
 * Edge Function'ların ortak kimlik yardımcıları (ADR-016, ADR-020). Import içermez: hem Deno hem
 * Jest/Metro tarafından okunabilir.
 */

/** Supabase Auth'un doğruladığı kullanıcı. `email` OAuth hesaplarında da dolu gelir. */
export type AuthUser = { id: string; email: string | null };

export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Erişim modu (ADR-020):
 * - `allowlist` (varsayılan): yalnız `ALLOWED_EMAILS` listesindeki hesaplar (ADR-009).
 * - `open`: oturum açmış her doğrulanmış hesap; maliyet kalıcı kota ile sınırlanır (BL-09, BL-14).
 */
export type AccessMode = 'allowlist' | 'open';

export function parseAccessMode(raw: string | undefined): AccessMode {
  return raw?.trim().toLowerCase() === 'open' ? 'open' : 'allowlist';
}

export function parseAllowedEmails(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.length > 0),
  );
}

/** Kullanıcı bu modda servisi kullanabilir mi? Boş izin listesi kimseyi kabul etmez. */
export function isUserAllowed(
  user: AuthUser,
  mode: AccessMode,
  allowedEmails: ReadonlySet<string>,
): boolean {
  if (mode === 'open') {
    return true;
  }
  return user.email !== null && allowedEmails.has(user.email.toLowerCase());
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1] : null;
}

/** Supabase Auth'un `/auth/v1/user` ucuyla belirteci doğrular; geçersizse null. */
export function createSupabaseUserLookup(options: {
  supabaseUrl: string;
  anonKey: string;
  fetch?: FetchFn;
}): (accessToken: string) => Promise<AuthUser | null> {
  const doFetch: FetchFn = options.fetch ?? ((url, init) => fetch(url, init));
  return async (accessToken) => {
    const response = await doFetch(`${options.supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: { apikey: options.anonKey, Authorization: `Bearer ${accessToken}` },
    });
    if (response.status === 401 || response.status === 403) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`auth ${response.status}`);
    }
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null) {
      return null;
    }
    const record = body as { id?: unknown; email?: unknown };
    if (typeof record.id !== 'string' || record.id.length === 0) {
      return null;
    }
    const email =
      typeof record.email === 'string' && record.email.length > 0 ? record.email : null;
    return { id: record.id, email };
  };
}
