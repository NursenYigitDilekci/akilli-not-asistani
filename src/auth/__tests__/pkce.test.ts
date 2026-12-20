/**
 * @jest-environment node
 */
import { createHash, randomBytes } from 'node:crypto';

import { base64UrlEncode, createPkcePair, parseCallbackUrl } from '../pkce';

describe('pkce', () => {
  it('base64url Node ile aynı sonucu verir (dolgusuz)', () => {
    for (const length of [0, 1, 2, 3, 4, 31, 32, 33]) {
      const bytes = randomBytes(length);
      expect(base64UrlEncode(new Uint8Array(bytes))).toBe(bytes.toString('base64url'));
    }
  });

  it('RFC 7636 ek B örneği', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    const pair = await createPkcePair(
      () => new Uint8Array(Buffer.from(verifier, 'base64url')),
      async (value) => createHash('sha256').update(value).digest('base64'),
    );
    expect(pair.verifier).toBe(verifier);
    expect(pair.challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('dönüş adresinin sorgu ve parça parametrelerini okur', () => {
    expect(parseCallbackUrl('akillinot://auth-callback?flow=recovery&code=a%20b')).toEqual({
      flow: 'recovery',
      code: 'a b',
    });
    expect(
      parseCallbackUrl('exp://1.2.3.4:8081/--/auth-callback?flow=oauth#error=access_denied&error_description=Hay+ır'),
    ).toEqual({ flow: 'oauth', error: 'access_denied', error_description: 'Hay ır' });
    expect(parseCallbackUrl('akillinot://auth-callback')).toEqual({});
  });
});
