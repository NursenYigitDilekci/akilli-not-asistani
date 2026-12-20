/**
 * @jest-environment node
 */
import { parseAccessMode, isUserAllowed, parseAllowedEmails } from '../auth.ts';
import { createDbQuota, parseLimit } from '../quota.ts';

describe('createDbQuota (BL-14)', () => {
  it('RPC’yi service role ile ve sınırlarla çağırır; yanıtı döner', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const quota = createDbQuota({
      supabaseUrl: 'https://ornek.supabase.co',
      serviceRoleKey: 'servis-anahtari',
      minuteLimit: 30,
      dailyLimit: 200,
      fetch: async (url, init) => {
        seen.push({ url, init });
        return new Response(JSON.stringify('daily_quota'), { status: 200 });
      },
    });
    expect(await quota.take('u-1')).toBe('daily_quota');
    expect(seen[0].url).toBe('https://ornek.supabase.co/rest/v1/rpc/consume_ai_quota');
    expect(JSON.parse(String(seen[0].init.body))).toEqual({
      p_user_id: 'u-1',
      p_minute_limit: 30,
      p_day_limit: 200,
    });
    expect((seen[0].init.headers as Record<string, string>).Authorization).toBe(
      'Bearer servis-anahtari',
    );
  });

  it('hata veya beklenmeyen yanıtta fırlatır', async () => {
    const failing = createDbQuota({
      supabaseUrl: 'https://x',
      serviceRoleKey: 'k',
      minuteLimit: 1,
      dailyLimit: 1,
      fetch: async () => new Response('', { status: 404 }),
    });
    await expect(failing.take('u')).rejects.toThrow();
    const odd = createDbQuota({
      supabaseUrl: 'https://x',
      serviceRoleKey: 'k',
      minuteLimit: 1,
      dailyLimit: 1,
      fetch: async () => new Response(JSON.stringify('belki'), { status: 200 }),
    });
    await expect(odd.take('u')).rejects.toThrow();
  });

  it('sınır ayrıştırma: pozitif tamsayı değilse varsayılan', () => {
    expect(parseLimit('50', 200)).toBe(50);
    expect(parseLimit('0', 200)).toBe(200);
    expect(parseLimit('abc', 200)).toBe(200);
    expect(parseLimit(undefined, 30)).toBe(30);
  });
});

describe('erişim modu', () => {
  it('yalnız «open» açık moddur', () => {
    expect(parseAccessMode('open')).toBe('open');
    expect(parseAccessMode(' OPEN ')).toBe('open');
    expect(parseAccessMode(undefined)).toBe('allowlist');
    expect(parseAccessMode('herkes')).toBe('allowlist');
  });

  it('izin listesi büyük/küçük harf duyarsızdır', () => {
    const allowed = parseAllowedEmails('A@ornek.com');
    expect(isUserAllowed({ id: '1', email: 'a@ORNEK.com' }, 'allowlist', allowed)).toBe(true);
    expect(isUserAllowed({ id: '2', email: 'b@ornek.com' }, 'allowlist', allowed)).toBe(false);
    expect(isUserAllowed({ id: '2', email: null }, 'open', allowed)).toBe(true);
  });
});
