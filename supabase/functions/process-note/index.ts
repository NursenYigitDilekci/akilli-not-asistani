/**
 * Supabase Edge Function giriş noktası (Deno). Yapılandırma yalnız sunucu ortam değişkenlerinden
 * («secrets») okunur; hiçbir anahtar koda veya mobil uygulamaya girmez.
 *
 * Gerekli secrets (bkz. docs/P4_KURULUM.md):
 * - ALLOWED_EMAILS: izinli e-posta(lar), virgülle ayrılmış.
 * - AI_ENGINE: `claude` (gerçek AI) veya `mock` (ücretsiz sunucu simülasyonu). Varsayılan `mock`.
 * - ANTHROPIC_API_KEY: yalnız AI_ENGINE=claude için.
 * - ANTHROPIC_MODEL (isteğe bağlı): varsayılan claude-opus-5-5.
 * SUPABASE_URL ve SUPABASE_ANON_KEY Supabase tarafından otomatik sağlanır.
 */
import Anthropic from '@anthropic-ai/sdk';

import { createClaudeEngine } from './claudeEngine.ts';
import {
  createHandler,
  createRateLimiter,
  createSupabaseUserLookup,
  parseAllowedEmails,
  type NoteEngine,
} from './handler.ts';
import { mockEngine } from './mockEngine.ts';

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`Eksik ortam değişkeni: ${name}`);
  }
  return value;
}

function selectEngine(): NoteEngine {
  if ((Deno.env.get('AI_ENGINE') ?? 'mock') === 'claude') {
    // SDK anahtarı ANTHROPIC_API_KEY'den okur; değer loglanmaz.
    requireEnv('ANTHROPIC_API_KEY');
    return createClaudeEngine({
      client: new Anthropic({ maxRetries: 1, timeout: 25_000 }),
      model: Deno.env.get('ANTHROPIC_MODEL'),
    });
  }
  return mockEngine;
}

const handler = createHandler({
  getUserEmail: createSupabaseUserLookup({
    supabaseUrl: requireEnv('SUPABASE_URL'),
    anonKey: requireEnv('SUPABASE_ANON_KEY'),
  }),
  allowedEmails: parseAllowedEmails(Deno.env.get('ALLOWED_EMAILS')),
  engine: selectEngine(),
  rateLimiter: createRateLimiter({ limit: 30, windowMs: 60_000 }),
  log: (event) => console.log(JSON.stringify(event)),
});

Deno.serve(handler);
