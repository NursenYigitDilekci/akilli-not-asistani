/**
 * Canlı sunucuda iki hesap ayrımı kontrolü (T47): `npm run test:hesap`.
 * E-posta ve parolalar yalnız burada, terminalde yazılır; parola ekranda görünmez, kaydedilmez ve
 * loglanmaz. AI çağrılmaz, ücret oluşmaz.
 */
import { createInterface } from 'node:readline/promises';
import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';

import { checkIsolation, IsolationSetupError } from './check.ts';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
if (!supabaseUrl || !anonKey) {
  console.error('.env.local içinde Supabase adresi veya anon anahtarı yok.');
  process.exit(1);
}
if (!process.stdin.isTTY) {
  console.error('Bu betik parola sorar; normal bir terminal penceresinde çalıştır.');
  process.exit(1);
}

let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) {
      process.stdout.write(chunk);
    }
    done();
  },
});
const prompt = createInterface({ input: process.stdin, output, terminal: true });

async function askAccount(label: string) {
  const email = (await prompt.question(`${label} e-postası: `)).trim();
  process.stdout.write(`${label} parolası (yazarken görünmez): `);
  muted = true;
  const password = await prompt.question('');
  muted = false;
  process.stdout.write('\n');
  return { email, password };
}

try {
  const test = await askAccount('Deneme hesabı');
  const other = await askAccount('Kendi hesabın');
  prompt.close();
  console.log('\nKontrol ediliyor…\n');
  const results = await checkIsolation({
    supabaseUrl,
    anonKey,
    test,
    other,
    markerId: `izolasyon-${randomUUID()}`,
    now: () => new Date().toISOString(),
  });
  for (const { name, ok, detail } of results) {
    console.log(`${ok ? 'GEÇTİ' : 'KALDI'}  ${name} (${detail})`);
  }
  const failed = results.filter((result) => !result.ok).length;
  console.log(failed === 0 ? '\nSONUÇ: GEÇTİ' : `\nSONUÇ: KALDI (${failed} madde)`);
  process.exitCode = failed === 0 ? 0 : 1;
} catch (error) {
  prompt.close();
  console.error(
    error instanceof IsolationSetupError
      ? `\nKontrol tamamlanamadı: ${error.message}`
      : '\nKontrol tamamlanamadı: sunucuya ulaşılamadı.',
  );
  process.exitCode = 1;
}
