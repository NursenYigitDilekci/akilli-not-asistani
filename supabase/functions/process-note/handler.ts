/**
 * Not işleme Edge Function'ının platformdan bağımsız çekirdeği (ADR-016).
 *
 * Sıra: yöntem → boyut → kimlik (Supabase Auth) → erişim (izinli e-posta veya açık mod) → hız sınırı
 * ve kalıcı kota → istek doğrulama →
 * motor (Claude veya sunucu simülasyonu) → çıktı doğrulama. AI yanıtı güvenilmeyen girdidir; mobil
 * uygulama da aynı doğrulayıcıyı ayrıca çalıştırır.
 *
 * Gizlilik: kullanıcı metni hiçbir zaman loglanmaz; yalnız hata kodu, model ve token sayıları.
 */
import {
  bearerToken,
  isUserAllowed,
  json,
  type AccessMode,
  type AuthUser,
} from '../_shared/auth.ts';
import {
  validateProcessorOutput,
  validateProcessRequest,
  type ProcessRequest,
} from '../_shared/noteContract.ts';
import type { QuotaGuard } from '../_shared/quota.ts';

export {
  createSupabaseUserLookup,
  parseAccessMode,
  parseAllowedEmails,
} from '../_shared/auth.ts';

export type EngineName = 'claude' | 'mock';

export type EngineUsage = { model: string; inputTokens: number; outputTokens: number };

export type EngineResult =
  | { kind: 'ok'; output: unknown; usage?: EngineUsage }
  /** Model reddetti, sınırda kesildi veya çıktı ayrıştırılamadı: tekrar denemek anlamsız. */
  | { kind: 'unusable'; reason: 'refusal' | 'max_tokens' | 'parse' };

export interface NoteEngine {
  readonly name: EngineName;
  /** Sağlayıcıya ulaşılamazsa/hata verirse fırlatır (istemci artan beklemeyle tekrar dener). */
  run(request: ProcessRequest): Promise<EngineResult>;
}

export type Logger = (event: Record<string, string | number | boolean>) => void;

export type HandlerDeps = {
  /** Belirteci Supabase Auth'a doğrulatır; geçersizse null. */
  getUser: (accessToken: string) => Promise<AuthUser | null>;
  /** Küçük harfe çevrilmiş izinli e-postalar (ALLOWED_EMAILS). Boşsa kimse izinli değildir. */
  allowedEmails: ReadonlySet<string>;
  /** Varsayılan `allowlist` (ADR-009). `open`: her doğrulanmış hesap (ADR-020). */
  accessMode?: AccessMode;
  engine: NoteEngine;
  /** Bellek içi hız sınırı (örnek başına). */
  rateLimiter?: RateLimiter;
  /** Kalıcı hız sınırı ve günlük kota (BL-14). Okunamazsa istek reddedilir (503). */
  quota?: QuotaGuard;
  log?: Logger;
};

/** İstek gövdesi üst sınırı (ham metin sınırı 4000 karakter + kategoriler için pay). */
export const MAX_BODY_BYTES = 32 * 1024;

export function createHandler(deps: HandlerDeps): (request: Request) => Promise<Response> {
  const log: Logger = deps.log ?? (() => {});

  return async (request) => {
    if (request.method !== 'POST') {
      return json(405, { error: 'method_not_allowed' });
    }
    const declaredLength = Number(request.headers.get('Content-Length') ?? '0');
    if (declaredLength > MAX_BODY_BYTES) {
      return json(413, { error: 'body_too_large' });
    }

    const token = bearerToken(request);
    if (token === null) {
      return json(401, { error: 'unauthorized' });
    }
    let user: AuthUser | null;
    try {
      user = await deps.getUser(token);
    } catch {
      log({ event: 'auth_check_failed' });
      return json(503, { error: 'auth_unavailable' });
    }
    if (user === null) {
      return json(401, { error: 'unauthorized' });
    }
    if (!isUserAllowed(user, deps.accessMode ?? 'allowlist', deps.allowedEmails)) {
      log({ event: 'forbidden' });
      return json(403, { error: 'forbidden' });
    }
    if (deps.rateLimiter && !deps.rateLimiter.tryTake(user.id)) {
      log({ event: 'rate_limited' });
      return json(429, { error: 'rate_limited' });
    }
    if (deps.quota) {
      let decision;
      try {
        decision = await deps.quota.take(user.id);
      } catch {
        log({ event: 'quota_unavailable' });
        return json(503, { error: 'quota_unavailable' });
      }
      if (decision !== 'ok') {
        log({ event: decision });
        return json(429, { error: decision });
      }
    }

    let text: string;
    try {
      text = await request.text();
    } catch {
      return json(400, { error: 'unreadable_body' });
    }
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
      return json(413, { error: 'body_too_large' });
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return json(400, { error: 'invalid_json' });
    }
    const validated = validateProcessRequest(body);
    if (!validated.ok) {
      return json(400, { error: validated.error });
    }

    let result: EngineResult;
    try {
      result = await deps.engine.run(validated.request);
    } catch {
      log({ event: 'engine_error', engine: deps.engine.name });
      return json(502, { error: 'upstream_error' });
    }
    if (result.kind === 'unusable') {
      log({ event: 'engine_unusable', engine: deps.engine.name, reason: result.reason });
      return json(422, { error: 'unusable_output', reason: result.reason });
    }

    const ids = new Set(validated.request.categories.map((category) => category.id));
    const output = validateProcessorOutput(result.output, ids);
    if (!output.ok) {
      log({ event: 'malformed_output', engine: deps.engine.name });
      return json(422, { error: 'unusable_output', reason: 'malformed' });
    }
    log({
      event: 'processed',
      engine: deps.engine.name,
      notes: output.notes.length,
      ...(result.usage
        ? {
            model: result.usage.model,
            inputTokens: result.usage.inputTokens,
            outputTokens: result.usage.outputTokens,
          }
        : {}),
    });
    return json(200, { notes: output.notes, engine: deps.engine.name });
  };
}

/**
 * Basit kayan pencere hız sınırı. Edge Function örnekleri kısa ömürlü olduğundan kesin değildir;
 * asıl maliyet koruması sağlayıcı konsolundaki harcama limitidir (rapor: kullanıcı adımları).
 */
export type RateLimiter = { tryTake(key: string): boolean };

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
}): RateLimiter {
  const now = options.now ?? (() => Date.now());
  const hits = new Map<string, number[]>();
  return {
    tryTake(key) {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((at) => t - at < options.windowMs);
      if (recent.length >= options.limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(t);
      hits.set(key, recent);
      return true;
    },
  };
}
