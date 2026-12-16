/**
 * Backend yapılandırması (ADR-016).
 *
 * `EXPO_PUBLIC_SUPABASE_URL` ve `EXPO_PUBLIC_SUPABASE_ANON_KEY` istemciye gömülmek için tasarlanmış
 * herkese açık değerlerdir (Supabase «publishable/anon» anahtarı); tek başlarına hiçbir veriye veya
 * AI'ya erişim vermez. AI sağlayıcı anahtarı (ANTHROPIC_API_KEY) hiçbir zaman burada olmaz; yalnız
 * Supabase'in sunucu tarafı «secrets» ayarındadır.
 *
 * İkisi de tanımlı değilse uygulama yerel simülasyonla (mock) çalışır.
 */
export type BackendConfig = {
  supabaseUrl: string;
  anonKey: string;
  /** Not işleme Edge Function adresi. */
  processUrl: string;
};

export function readBackendConfig(
  env: Record<string, string | undefined> = {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  },
): BackendConfig | null {
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey || !/^https:\/\//.test(url)) {
    return null;
  }
  return { supabaseUrl: url, anonKey, processUrl: `${url}/functions/v1/process-note` };
}
