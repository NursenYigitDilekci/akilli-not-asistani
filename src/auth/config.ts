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
  /**
   * Uygulamada görünen giriş seçenekleri (ADR-020). Sunucuda da açılmaları gerekir; buradaki
   * bayraklar yalnız düğmeleri gösterir, yetki vermez.
   */
  features: AuthFeatures;
};

export type AuthFeatures = {
  /** «Hesap oluştur» ve «Parolamı unuttum» (BL-09). */
  signup: boolean;
  /** Google ile giriş (BL-15). */
  google: boolean;
  /** Apple ile giriş (BL-15; yalnız iOS, ücretli Apple geliştirici hesabı gerektirir). */
  apple: boolean;
};

function flag(value: string | undefined): boolean {
  return value?.trim() === '1' || value?.trim().toLowerCase() === 'true';
}

export function readBackendConfig(
  env: Record<string, string | undefined> = {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    EXPO_PUBLIC_AUTH_SIGNUP: process.env.EXPO_PUBLIC_AUTH_SIGNUP,
    EXPO_PUBLIC_AUTH_GOOGLE: process.env.EXPO_PUBLIC_AUTH_GOOGLE,
    EXPO_PUBLIC_AUTH_APPLE: process.env.EXPO_PUBLIC_AUTH_APPLE,
  },
): BackendConfig | null {
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey || !/^https:\/\//.test(url)) {
    return null;
  }
  return {
    supabaseUrl: url,
    anonKey,
    processUrl: `${url}/functions/v1/process-note`,
    features: {
      signup: flag(env.EXPO_PUBLIC_AUTH_SIGNUP),
      google: flag(env.EXPO_PUBLIC_AUTH_GOOGLE),
      apple: flag(env.EXPO_PUBLIC_AUTH_APPLE),
    },
  };
}
