/**
 * Hesap silme (BL-09, ADR-020). Uygulama mağazaları, kayıt sunan uygulamalarda uygulama içinden hesap
 * silmeyi ister. Kullanıcı yalnız kendi hesabını silebilir: kimlik, isteğin oturum belirtecinden
 * alınır; gövdedeki hiçbir kimlik dikkate alınmaz.
 *
 * Silme Supabase Auth yönetici ucuyla yapılır (service role yalnız sunucuda). Eşitleme tabloları ve
 * kota sayaçları `auth.users`'a `ON DELETE CASCADE` ile bağlı olduğu için birlikte silinir.
 * Cihazdaki notlar uygulamada ayrıca (kullanıcının seçimiyle) silinir.
 */
import { bearerToken, json, type AuthUser } from '../_shared/auth.ts';

export type DeleteAccountDeps = {
  getUser: (accessToken: string) => Promise<AuthUser | null>;
  /** Yönetici API'siyle kullanıcıyı siler; başarısızsa fırlatır. */
  deleteUser: (userId: string) => Promise<void>;
  log?: (event: Record<string, string | number | boolean>) => void;
};

export function createDeleteAccountHandler(
  deps: DeleteAccountDeps,
): (request: Request) => Promise<Response> {
  const log = deps.log ?? (() => {});
  return async (request) => {
    if (request.method !== 'POST') {
      return json(405, { error: 'method_not_allowed' });
    }
    const token = bearerToken(request);
    if (token === null) {
      return json(401, { error: 'unauthorized' });
    }
    let user: AuthUser | null;
    try {
      user = await deps.getUser(token);
    } catch {
      log({ event: 'auth_check_failed' });
      return json(503, { error: 'auth_unavailable' });
    }
    if (user === null) {
      return json(401, { error: 'unauthorized' });
    }
    try {
      await deps.deleteUser(user.id);
    } catch {
      log({ event: 'delete_failed' });
      return json(502, { error: 'delete_failed' });
    }
    log({ event: 'account_deleted' });
    return json(200, { deleted: true });
  };
}

/** Supabase Auth yönetici API'si: `DELETE /auth/v1/admin/users/{id}`. */
export function createAdminUserDeleter(options: {
  supabaseUrl: string;
  serviceRoleKey: string;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
}): (userId: string) => Promise<void> {
  const doFetch = options.fetch ?? ((url: string, init: RequestInit) => fetch(url, init));
  return async (userId) => {
    const response = await doFetch(
      `${options.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
        headers: {
          apikey: options.serviceRoleKey,
          Authorization: `Bearer ${options.serviceRoleKey}`,
        },
      },
    );
    // Zaten silinmişse (404) amaç gerçekleşmiştir.
    if (!response.ok && response.status !== 404) {
      throw new Error(`admin ${response.status}`);
    }
  };
}
