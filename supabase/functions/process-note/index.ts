/**
 * Supabase Edge Function giriş noktası (Deno). Yapılandırma yalnız sunucu ortam değişkenlerinden
 * («secrets») okunur; hiçbir anahtar koda veya mobil uygulamaya girmez.
 *
 * Gerekli secrets (bkz. docs/P4_KURULUM.md):
 * - ALLOWED_EMAILS: izinli e-posta(lar), virgülle ayrılmış (ACCESS_MODE=allowlist iken).
 * - ACCESS_MODE (isteğe bağlı): `allowlist` (varsayılan) veya `open` (her doğrulanmış hesap; ADR-020).
 * - QUOTA_STORE (isteğe bağlı): `db` ise kalıcı kota (migration `ai_quota` uygulanmış olmalı).
 *   AI_MINUTE_LIMIT (varsayılan 30) ve AI_DAILY_LIMIT (varsayılan 200) kullanıcı başınadır.
 * - AI_ENGINE: `claude` (gerçek AI) veya `mock` (ücretsiz sunucu simülasyonu). Varsayılan `mock`.
 * - ANTHROPIC_API_KEY: yalnız AI_ENGINE=claude için.
 * - ANTHROPIC_MODEL (isteğe bağlı): varsayılan claude-opus-5-5.
 * SUPABASE_URL, SUPABASE_ANON_KEY ve SUPABASE_SERVICE_ROLE_KEY Supabase tarafından otomatik sağlanır.
 */
import Anthropic from '@anthropic-ai/sdk';

import { createClaudeEngine } from './claudeEngine.ts';
import {
  createHandler,
  createRateLimiter,
  createSupabaseUserLookup,
  parseAccessMode,
  parseAllowedEmails,
  type NoteEngine,
} from './handler.ts';
import {
  createDbQuota,
  DEFAULT_DAILY_LIMIT,
  DEFAULT_MINUTE_LIMIT,
  parseLimit,
} from '../_shared/quota.ts';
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

const minuteLimit = parseLimit(Deno.env.get('AI_MINUTE_LIMIT'), DEFAULT_MINUTE_LIMIT);

const handler = createHandler({
  getUser: createSupabaseUserLookup({
    supabaseUrl: requireEnv('SUPABASE_URL'),
    anonKey: requireEnv('SUPABASE_ANON_KEY'),
  }),
  allowedEmails: parseAllowedEmails(Deno.env.get('ALLOWED_EMAILS')),
  accessMode: parseAccessMode(Deno.env.get('ACCESS_MODE')),
  engine: selectEngine(),
  rateLimiter: createRateLimiter({ limit: minuteLimit, windowMs: 60_000 }),
  quota:
    Deno.env.get('QUOTA_STORE') === 'db'
      ? createDbQuota({
          supabaseUrl: requireEnv('SUPABASE_URL'),
          serviceRoleKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
          minuteLimit,
          dailyLimit: parseLimit(Deno.env.get('AI_DAILY_LIMIT'), DEFAULT_DAILY_LIMIT),
        })
      : undefined,
  log: (event) => console.log(JSON.stringify(event)),
});

Deno.serve(handler);
