/**
 * Not işleme Edge Function'ının platformdan bağımsız çekirdeği (ADR-016).
 *
 * Sıra: yöntem → boyut → kimlik (Supabase Auth) → izinli e-posta → hız sınırı → istek doğrulama →
 * motor (Claude veya sunucu simülasyonu) → çıktı doğrulama. AI yanıtı güvenilmeyen girdidir; mobil
 * uygulama da aynı doğrulayıcıyı ayrıca çalıştırır.
 *
 * Gizlilik: kullanıcı metni hiçbir zaman loglanmaz; yalnız hata kodu, model ve token sayıları.
 */
import {
  validateProcessorOutput,
  validateProcessRequest,
  type ProcessRequest,
} from '../_shared/noteContract.ts';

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
  getUserEmail: (accessToken: string) => Promise<string | null>;
  /** Küçük harfe çevrilmiş izinli e-postalar (ALLOWED_EMAILS). Boşsa kimse izinli değildir. */
  allowedEmails: ReadonlySet<string>;
  engine: NoteEngine;
  rateLimiter?: RateLimiter;
  log?: Logger;
};

/** İstek gövdesi üst sınırı (ham metin sınırı 4000 karakter + kategoriler için pay). */
export const MAX_BODY_BYTES = 32 * 1024;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1] : null;
}

export function parseAllowedEmails(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.length > 0),
  );
}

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
    let email: string | null;
    try {
      email = await deps.getUserEmail(token);
    } catch {
      log({ event: 'auth_check_failed' });
      return json(503, { error: 'auth_unavailable' });
    }
    if (email === null) {
      return json(401, { error: 'unauthorized' });
    }
    if (!deps.allowedEmails.has(email.toLowerCase())) {
      log({ event: 'forbidden' });
      return json(403, { error: 'forbidden' });
    }
    if (deps.rateLimiter && !deps.rateLimiter.tryTake(email.toLowerCase())) {
      log({ event: 'rate_limited' });
      return json(429, { error: 'rate_limited' });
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

/** Supabase Auth'un `/auth/v1/user` ucuyla belirteci doğrular ve e-postayı döner. */
export function createSupabaseUserLookup(options: {
  supabaseUrl: string;
  anonKey: string;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
}): (accessToken: string) => Promise<string | null> {
  const doFetch = options.fetch ?? ((url: string, init: RequestInit) => fetch(url, init));
  return async (accessToken) => {
    const response = await doFetch(`${options.supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: { apikey: options.anonKey, Authorization: `Bearer ${accessToken}` },
    });
    if (response.status === 401 || response.status === 403) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`auth ${response.status}`);
    }
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null && 'email' in body) {
      const email = (body as { email: unknown }).email;
      return typeof email === 'string' && email.length > 0 ? email : null;
    }
    return null;
  };
}
