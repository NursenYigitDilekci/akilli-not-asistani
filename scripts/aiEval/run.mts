/**
 * Gerçek AI doğruluk seti çalıştırıcısı (BL-16). HER ÇALIŞTIRMA ÜCRETLİDİR (Anthropic token).
 *
 * Güvenlik: Anthropic anahtarı burada YOKTUR ve gerekmez. Betik uygulamanın kullandığı güvenli
 * Edge Function'ı izinli hesapla çağırır (ADR-016). E-posta/parola yalnız ortam değişkeninden
 * okunur, hiçbir yere yazılmaz ve loglanmaz. Örnekler sentetiktir.
 *
 * Kullanım (PowerShell):
 *   $env:EVAL_EMAIL='...'; $env:EVAL_PASSWORD='...'; npm run eval:ai -- --onayla
 * `--onayla` olmadan yalnız plan ve tahmini maliyet yazılır; istek atılmaz.
 */
import { EVAL_CASES, EVAL_CATEGORIES, EVAL_TODAY } from './cases.ts';
import { type ActualNote, type CaseScore, scoreCase, summarize } from './score.ts';

/** Sunucu hız sınırı dakikada 30 istek; aradaki bekleme bunun altında kalır. */
const PAUSE_MS = 2500;
/** Haiku 5.5 ile istek başına kabaca üst sınır (P4_KURULUM: ≈0,0001–0,0004 USD); yalnız bilgi. */
const ESTIMATED_USD_PER_REQUEST = 0.0005;

function env(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim().length === 0) {
    console.error(`Eksik ortam değişkeni: ${name}`);
    process.exit(1);
  }
  return value.trim();
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function signIn(url: string, anonKey: string, email: string, password: string) {
  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    console.error(`Giriş başarısız (HTTP ${response.status}).`);
    process.exit(1);
  }
  const body = (await response.json()) as { access_token?: string };
  if (typeof body.access_token !== 'string') {
    console.error('Giriş yanıtında belirteç yok.');
    process.exit(1);
  }
  return body.access_token;
}

async function main() {
  const confirmed = process.argv.includes('--onayla');
  const estimate = (EVAL_CASES.length * ESTIMATED_USD_PER_REQUEST).toFixed(3);
  console.log(`AI doğruluk seti: ${EVAL_CASES.length} sentetik giriş, bugün = ${EVAL_TODAY}.`);
  console.log(`Tahmini maliyet: ~${estimate} USD (Haiku 5.5; gerçek tutar Console'da).`);
  if (!confirmed) {
    console.log('İstek atılmadı. Çalıştırmak için: npm run eval:ai -- --onayla');
    return;
  }

  const url = env('EXPO_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
  const anonKey = env('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  const token = await signIn(url, anonKey, env('EVAL_EMAIL'), env('EVAL_PASSWORD'));

  const scores: CaseScore[] = [];
  let engine: unknown = null;
  for (const [index, testCase] of EVAL_CASES.entries()) {
    if (index > 0) {
      await sleep(PAUSE_MS);
    }
    const response = await fetch(`${url}/functions/v1/process-note`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        inputId: `eval-${testCase.id}-${Date.now()}`,
        rawText: testCase.input,
        categories: EVAL_CATEGORIES,
        today: EVAL_TODAY,
      }),
    });
    if (!response.ok) {
      scores.push({ id: testCase.id, countOk: false, checks: 1, passed: 0, problems: [`HTTP ${response.status}`] });
      console.log(`✗ ${testCase.id}: HTTP ${response.status}`);
      continue;
    }
    const body = (await response.json()) as { notes?: ActualNote[]; engine?: unknown };
    engine = body.engine ?? engine;
    const score = scoreCase(testCase, body.notes ?? []);
    scores.push(score);
    console.log(
      `${score.problems.length === 0 ? '✓' : '✗'} ${testCase.id} (${score.passed}/${score.checks})` +
        (score.problems.length > 0 ? ` — ${score.problems.join('; ')}` : ''),
    );
  }

  const summary = summarize(scores);
  console.log('');
  console.log(`Motor: ${String(engine)}`);
  if (engine !== 'claude') {
    console.log('UYARI: Sunucu gerçek AI ile çalışmıyor; sonuç AI doğruluğu sayılmaz.');
  }
  console.log(`Kusursuz giriş: ${summary.casesPerfect}/${summary.cases}`);
  console.log(
    `Kontrol: ${summary.passed}/${summary.checks} (%${Math.round((100 * summary.passed) / summary.checks)})`,
  );
}

void main();
