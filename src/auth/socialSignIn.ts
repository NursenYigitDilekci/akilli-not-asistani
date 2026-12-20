import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { AuthError, type AuthClient, type Session } from './authClient';
import { base64UrlEncode, parseCallbackUrl } from './pkce';

/**
 * Google ile giriş (BL-15): Supabase'in yetkilendirme sayfası sistem tarayıcısında açılır; dönüşte
 * gelen tek kullanımlık kod PKCE ile oturuma çevrilir. Uygulama Google parolasını hiç görmez.
 * Vazgeçilirse `null`.
 */
export async function signInWithGoogle(client: AuthClient): Promise<Session | null> {
  const url = await client.oauthUrl('google');
  const redirect = Linking.createURL('auth-callback');
  const result = await WebBrowser.openAuthSessionAsync(url, redirect);
  if (result.type !== 'success') {
    return null;
  }
  const params = parseCallbackUrl(result.url);
  if (params.error !== undefined) {
    throw new AuthError(
      'invalid_credentials',
      params.error === 'access_denied' ? 'Google girişi iptal edildi.' : 'Google ile giriş yapılamadı.',
    );
  }
  if (params.code === undefined) {
    throw new AuthError('invalid_link', 'Google girişi tamamlanamadı. Tekrar deneyin.');
  }
  return client.exchangeCode(params.code);
}

/** Apple ile giriş bu cihazda kullanılabilir mi? (Yalnız iOS 13+.) */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') {
    return false;
  }
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

/**
 * Apple ile giriş (BL-15): Apple cihazda kimlik belirteci verir, Supabase doğrular. Tekrar oynatmayı
 * önlemek için Apple'a nonce'un SHA-256 özeti, Supabase'e ham hali gönderilir. Vazgeçilirse `null`.
 * Çalışması için ücretli Apple geliştirici hesabında «Sign in with Apple» yetkisi gerekir.
 */
export async function signInWithApple(client: AuthClient): Promise<Session | null> {
  const rawNonce = base64UrlEncode(Crypto.getRandomBytes(32));
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      (error as { code?: unknown }).code === 'ERR_REQUEST_CANCELED'
    ) {
      return null;
    }
    throw new AuthError('invalid_credentials', 'Apple ile giriş yapılamadı.');
  }
  if (credential.identityToken === null) {
    throw new AuthError('invalid_credentials', 'Apple kimlik bilgisi alınamadı.');
  }
  return client.signInWithIdToken('apple', credential.identityToken, rawNonce);
}
