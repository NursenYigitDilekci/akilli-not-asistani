import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import type { VerifierStore } from './authClient';
import { createPkcePair, type PkcePair } from './pkce';

const KEY = 'akillinot.pkce.v1';

/** PKCE doğrulayıcısı güvenli depoda, yalnız akış bitene kadar durur. */
export const securePkceVerifierStore: VerifierStore = {
  load: () => SecureStore.getItemAsync(KEY),
  save: (verifier) => SecureStore.setItemAsync(KEY, verifier),
  clear: () => SecureStore.deleteItemAsync(KEY),
};

export function createExpoPkcePair(): Promise<PkcePair> {
  return createPkcePair(
    (count) => Crypto.getRandomBytes(count),
    (value) =>
      Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value, {
        encoding: Crypto.CryptoEncoding.BASE64,
      }),
  );
}
