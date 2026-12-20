/**
 * @jest-environment node
 */
import { createAdminUserDeleter, createDeleteAccountHandler } from '../handler.ts';

// Sentetik kimlikler; gerçek hesap değildir.
function request(token: string | null, method = 'POST', body?: unknown) {
  const headers: Record<string, string> = {};
  if (token !== null) {
    headers.Authorization = `Bearer ${token}`;
  }
  return new Request('https://ornek.supabase.co/functions/v1/delete-account', {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe('delete-account (BL-09)', () => {
  function setup(deleteUser: (id: string) => Promise<void> = async () => undefined) {
    const deleted: string[] = [];
    const logs: Record<string, unknown>[] = [];
    const handler = createDeleteAccountHandler({
      getUser: async (token) => (token === 'gecerli' ? { id: 'u-1', email: 'a@ornek.com' } : null),
      deleteUser: async (id) => {
        deleted.push(id);
        await deleteUser(id);
      },
      log: (event) => logs.push(event),
    });
    return { handler, deleted, logs };
  }

  it('yalnız oturumdaki kullanıcıyı siler; gövdedeki kimliği yok sayar', async () => {
    const { handler, deleted, logs } = setup();
    const response = await handler(request('gecerli', 'POST', { userId: 'u-baskasi' }));
    expect(response.status).toBe(200);
    expect(deleted).toEqual(['u-1']);
    expect(JSON.stringify(logs)).not.toContain('a@ornek.com');
  });

  it('oturumsuz/geçersiz istek 401, yanlış yöntem 405', async () => {
    const { handler, deleted } = setup();
    expect((await handler(request(null))).status).toBe(401);
    expect((await handler(request('sahte'))).status).toBe(401);
    expect((await handler(request('gecerli', 'GET'))).status).toBe(405);
    expect(deleted).toEqual([]);
  });

  it('silme başarısızsa 502', async () => {
    const { handler } = setup(() => Promise.reject(new Error('x')));
    expect((await handler(request('gecerli'))).status).toBe(502);
  });

  it('yönetici API’si: doğru adres ve anahtar; 404 başarı sayılır', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    let status = 200;
    const remove = createAdminUserDeleter({
      supabaseUrl: 'https://ornek.supabase.co',
      serviceRoleKey: 'servis',
      fetch: async (url, init) => {
        calls.push({ url, init });
        return new Response(null, { status });
      },
    });
    await remove('u-1');
    expect(calls[0].url).toBe('https://ornek.supabase.co/auth/v1/admin/users/u-1');
    expect(calls[0].init.method).toBe('DELETE');
    status = 404;
    await expect(remove('u-1')).resolves.toBeUndefined();
    status = 500;
    await expect(remove('u-1')).rejects.toThrow();
  });
});
