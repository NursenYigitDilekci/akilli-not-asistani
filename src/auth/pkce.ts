/**
 * PKCE (RFC 7636) yardımcıları: e-posta onayı, parola sıfırlama ve Google/Apple dönüşleri uygulamaya
 * yalnız tek kullanımlık bir «kod» ile gelir; kodu oturuma çevirmek için bu cihazda saklanan
 * doğrulayıcı gerekir. Böylece bağlantıyı ele geçiren başka bir uygulama oturum alamaz (ADR-020).
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Bayt dizisini base64url'e (dolgusuz) çevirir. */
export function base64UrlEncode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += ALPHABET[(triple >> 18) & 63] + ALPHABET[(triple >> 12) & 63];
    if (i + 1 < bytes.length) {
      out += ALPHABET[(triple >> 6) & 63];
    }
    if (i + 2 < bytes.length) {
      out += ALPHABET[triple & 63];
    }
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_');
}

/** Standart base64'ü base64url'e (dolgusuz) çevirir. */
export function base64ToBase64Url(base64: string): string {
  return base64.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export type PkcePair = { verifier: string; challenge: string };

/**
 * Doğrulayıcı: 32 rastgele bayt (43 karakter). Meydan okuma: SHA-256(doğrulayıcı), base64url.
 * Kripto işlevleri dışarıdan verilir (uygulamada expo-crypto, testte Node).
 */
export async function createPkcePair(
  randomBytes: (count: number) => Uint8Array,
  sha256Base64: (value: string) => Promise<string>,
): Promise<PkcePair> {
  const verifier = base64UrlEncode(randomBytes(32));
  const challenge = base64ToBase64Url(await sha256Base64(verifier));
  return { verifier, challenge };
}

/**
 * Dönüş adresindeki sorgu ve parça (#) parametrelerini okur. Hata varsa `error` dolu gelir.
 * Örnek: `akillinot://auth-callback?flow=recovery&code=abc`.
 */
export function parseCallbackUrl(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const queryStart = url.indexOf('?');
  const hashStart = url.indexOf('#');
  const parts: string[] = [];
  if (queryStart >= 0) {
    parts.push(url.slice(queryStart + 1, hashStart > queryStart ? hashStart : undefined));
  }
  if (hashStart >= 0) {
    parts.push(url.slice(hashStart + 1));
  }
  for (const part of parts) {
    for (const pair of part.split('&')) {
      if (pair.length === 0) {
        continue;
      }
      const eq = pair.indexOf('=');
      const key = decodeURIComponent((eq >= 0 ? pair.slice(0, eq) : pair).replace(/\+/g, ' '));
      const value = eq >= 0 ? decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, ' ')) : '';
      params[key] = value;
    }
  }
  return params;
}
