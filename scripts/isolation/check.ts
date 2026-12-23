/**
 * İki hesabın eşitleme kayıtlarının birbirinden ayrı olduğunu kontrol eder (T47, ADR-021).
 *
 * Sentetik tek bir kayıt yalnız ilk (deneme) hesaba yazılır ve sonunda silinir. İkinci hesap yalnız
 * okunur. Mevcut kayıtların içeriği hiç istenmez: sorgular yalnız `user_id` ve `id` sütunlarını alır.
 */
export type Account = { email: string; password: string };
export type CheckResult = { name: string; ok: boolean; detail: string };

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
type Session = { token: string; userId: string };
type Row = { user_id: string; id: string };

export class IsolationSetupError extends Error {}

export async function checkIsolation(deps: {
  supabaseUrl: string;
  anonKey: string;
  test: Account;
  other: Account;
  markerId: string;
  now: () => string;
  fetch?: FetchLike;
}): Promise<CheckResult[]> {
  const doFetch: FetchLike = deps.fetch ?? ((url, init) => fetch(url, init));
  const base = deps.supabaseUrl.replace(/\/+$/, '');
  const results: CheckResult[] = [];
  const add = (name: string, ok: boolean, detail: string) => results.push({ name, ok, detail });

  function request(path: string, token: string | null, body?: unknown) {
    return doFetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        apikey: deps.anonKey,
        'Content-Type': 'application/json',
        ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  async function signIn(account: Account, label: string): Promise<Session> {
    const response = await request('/auth/v1/token?grant_type=password', null, account);
    const body = (await response.json().catch(() => null)) as {
      access_token?: string;
      user?: { id?: string };
    } | null;
    if (!response.ok || !body?.access_token || !body.user?.id) {
      throw new IsolationSetupError(`${label} girişi başarısız (HTTP ${response.status}).`);
    }
    return { token: body.access_token, userId: body.user.id };
  }

  /** `scope=local`: yalnız bu betiğin oturumu kapanır, telefondaki oturum açık kalır. */
  const signOut = (session: Session) =>
    request('/auth/v1/logout?scope=local', session.token, {}).catch(() => undefined);

  async function readRows(session: Session, filter = ''): Promise<Row[]> {
    const response = await request(
      `/rest/v1/sync_records?select=user_id,id${filter}&limit=1000`,
      session.token,
    );
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(body)) {
      throw new IsolationSetupError(`Kayıtlar okunamadı (HTTP ${response.status}).`);
    }
    return body as Row[];
  }

  async function pushMarker(session: Session, deleted: boolean): Promise<boolean> {
    const response = await request('/rest/v1/rpc/sync_push', session.token, {
      p_records: [
        {
          entity: 'note',
          id: deps.markerId,
          modified_at: deps.now(),
          deleted,
          data: deleted ? null : { text: 'Hesap ayrımı deneme kaydı' },
        },
      ],
    });
    return response.ok;
  }

  const test = await signIn(deps.test, 'Deneme hesabı');
  let other: Session | null = null;
  let markerWritten = false;
  try {
    other = await signIn(deps.other, 'Kendi hesabın');
    if (test.userId === other.userId) {
      throw new IsolationSetupError('İki giriş de aynı hesaba ait; iki farklı hesap gerekir.');
    }

    markerWritten = await pushMarker(test, false);
    const testRows = await readRows(test);
    const otherRows = await readRows(other);

    // Önce okumanın gerçekten çalıştığı gösterilir; yoksa «0 kayıt» yanlış güven verirdi.
    add(
      'Deneme hesabı kendi kaydını görüyor',
      markerWritten && testRows.some((row) => row.id === deps.markerId),
      `${testRows.length} kayıt`,
    );
    add('Kendi hesabının sunucuda kaydı var', otherRows.length > 0, `${otherRows.length} kayıt`);

    const foreignToTest = testRows.filter((row) => row.user_id !== test.userId).length;
    add('Deneme hesabı başkasının kaydını görmüyor', foreignToTest === 0, `${foreignToTest} yabancı`);
    const foreignToOther = otherRows.filter((row) => row.user_id !== other?.userId).length;
    add('Kendi hesabın başkasının kaydını görmüyor', foreignToOther === 0, `${foreignToOther} yabancı`);

    const asked = (await readRows(test, `&user_id=eq.${other.userId}`)).length;
    const askedBack = (await readRows(other, `&id=eq.${deps.markerId}`)).length;
    add(
      'Açıkça istense de karşı hesabın kaydı gelmiyor',
      asked === 0 && askedBack === 0,
      `${asked} / ${askedBack} kayıt`,
    );

    // Gövde bilerek geçersizdir (`entity`): yetki kuralı bir gün bozulsa bile kayıt oluşmaz.
    const write = await request('/rest/v1/sync_records', test.token, {
      user_id: other.userId,
      entity: 'izolasyon-kontrolu',
      id: deps.markerId,
      modified_at: deps.now(),
      deleted: true,
    });
    add(
      'Deneme hesabı karşı hesaba yazamıyor',
      write.status === 401 || write.status === 403,
      `HTTP ${write.status}`,
    );
  } finally {
    if (markerWritten) {
      const cleaned = await pushMarker(test, true).catch(() => false);
      add('Deneme kaydı silindi', cleaned, cleaned ? 'temiz' : 'silinemedi');
    }
    await signOut(test);
    if (other !== null) {
      await signOut(other);
    }
  }
  return results;
}
