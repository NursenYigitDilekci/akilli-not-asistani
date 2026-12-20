import type { FetchLike } from '../auth/authClient';
import type { RemoteEngine } from './outcomeMessage';
import { ProcessorAuthError, type NoteProcessor, type ProcessRequest } from './processor';

/**
 * Güvenli backend üzerinden işleme (ADR-016). Mobil uygulama AI sağlayıcısıyla doğrudan konuşmaz;
 * yalnız kendi Edge Function'ına, kullanıcının oturum belirteciyle istek atar.
 *
 * Yanıt eşlemesi (sunucu sözleşmesi `supabase/functions/process-note/handler.ts`):
 * - 200 → `{ notes, engine }`; `notes` kuyrukta yeniden doğrulanır.
 * - 401 → belirteç bir kez yenilenip tekrar denenir; yine 401 ise `signed_out` (deneme sayılmaz).
 * - 403 → hesap izinli değil, `forbidden` (deneme sayılmaz).
 * - 400/413/422 → işlenemez istek/yanıt: `null` döner, kuyruk «bozuk yanıt» sayar (tekrar denenmez).
 * - 429 `daily_quota` → günlük kota doldu, `quota` (deneme sayılmaz, BL-14).
 * - 429/5xx/ağ hatası → hata fırlatılır; artan beklemeyle tekrar denenir.
 */
export type RemoteProcessorDeps = {
  processUrl: string;
  anonKey: string;
  getAccessToken: (options?: { forceRefresh?: boolean }) => Promise<string | null>;
  fetch?: FetchLike;
  timeoutMs?: number;
  /** Sunucunun bildirdiği motor (gerçek AI mı, sunucu simülasyonu mu); ekran etiketi için. */
  onEngine?: (engine: RemoteEngine) => void;
};

/** Gerçek AI çağrısı mock'tan yavaştır; düşünme dahil makul üst sınır. */
export const REMOTE_TIMEOUT_MS = 30_000;

export class RemoteServiceError extends Error {
  constructor(readonly status: number) {
    super(`Sunucu hatası (${status})`);
    this.name = 'RemoteServiceError';
  }
}

function readEngine(body: unknown): RemoteEngine | null {
  if (typeof body === 'object' && body !== null && 'engine' in body) {
    const engine = (body as { engine: unknown }).engine;
    if (engine === 'claude' || engine === 'mock') {
      return engine;
    }
  }
  return null;
}

export function createRemoteProcessor(deps: RemoteProcessorDeps): NoteProcessor {
  const doFetch: FetchLike = deps.fetch ?? ((url, init) => fetch(url, init));

  async function send(request: ProcessRequest, token: string): Promise<Response> {
    return doFetch(deps.processUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: deps.anonKey,
        'Content-Type': 'application/json',
      },
      // Yalnız gerekli alanlar gönderilir: giriş kimliği, ham metin, kategori kimlik/adları ve
      // göreli tarihler için cihazın bugünkü tarihi.
      body: JSON.stringify({
        inputId: request.inputId,
        rawText: request.rawText,
        categories: request.categories.map(({ id, name }) => ({ id, name })),
        ...(request.today === undefined ? {} : { today: request.today }),
        ...(request.examples === undefined || request.examples.length === 0
          ? {}
          : {
              examples: request.examples.map(({ text, categoryId }) => ({ text, categoryId })),
            }),
      }),
    });
  }

  return {
    kind: 'remote',
    requiresNetwork: true,
    requiresSignIn: true,
    timeoutMs: deps.timeoutMs ?? REMOTE_TIMEOUT_MS,

    async process(request) {
      const token = await deps.getAccessToken();
      if (token === null) {
        throw new ProcessorAuthError('signed_out');
      }
      let response = await send(request, token);
      if (response.status === 401) {
        const refreshed = await deps.getAccessToken({ forceRefresh: true });
        if (refreshed === null) {
          throw new ProcessorAuthError('signed_out');
        }
        response = await send(request, refreshed);
        if (response.status === 401) {
          throw new ProcessorAuthError('signed_out');
        }
      }
      if (response.status === 403) {
        throw new ProcessorAuthError('forbidden');
      }
      if (response.status === 429) {
        const body: unknown = await response.json().catch(() => null);
        if (
          typeof body === 'object' &&
          body !== null &&
          (body as { error?: unknown }).error === 'daily_quota'
        ) {
          throw new ProcessorAuthError('quota');
        }
        throw new RemoteServiceError(429);
      }
      if (response.status === 400 || response.status === 413 || response.status === 422) {
        return null;
      }
      if (!response.ok) {
        throw new RemoteServiceError(response.status);
      }
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        return null;
      }
      const engine = readEngine(body);
      if (engine !== null) {
        deps.onEngine?.(engine);
      }
      return body;
    },
  };
}
