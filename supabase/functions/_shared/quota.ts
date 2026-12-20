/**
 * Kalıcı hız sınırı ve günlük kota (BL-14, ADR-020). Sayaç Supabase veritabanında
 * (`public.ai_quota`, `public.consume_ai_quota`) tutulur; böylece fonksiyon örnekleri değişse de
 * sınır korunur. Yalnız sunucu (service role) çağırır; tabloya istemci erişimi yoktur (RLS, politika yok).
 */
import type { FetchFn } from './auth.ts';

export type QuotaDecision = 'ok' | 'rate_limited' | 'daily_quota';

export interface QuotaGuard {
  /** Bir AI çağrısı hakkı ister. Sayaç okunamazsa fırlatır (çağıran güvenli tarafta kalıp reddeder). */
  take(userId: string): Promise<QuotaDecision>;
}

export const DEFAULT_MINUTE_LIMIT = 30;
export const DEFAULT_DAILY_LIMIT = 200;

export function parseLimit(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function createDbQuota(options: {
  supabaseUrl: string;
  serviceRoleKey: string;
  minuteLimit: number;
  dailyLimit: number;
  fetch?: FetchFn;
}): QuotaGuard {
  const doFetch: FetchFn = options.fetch ?? ((url, init) => fetch(url, init));
  return {
    async take(userId) {
      const response = await doFetch(`${options.supabaseUrl}/rest/v1/rpc/consume_ai_quota`, {
        method: 'POST',
        headers: {
          apikey: options.serviceRoleKey,
          Authorization: `Bearer ${options.serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_user_id: userId,
          p_minute_limit: options.minuteLimit,
          p_day_limit: options.dailyLimit,
        }),
      });
      if (!response.ok) {
        throw new Error(`quota ${response.status}`);
      }
      const decision: unknown = await response.json();
      if (decision === 'ok' || decision === 'rate_limited' || decision === 'daily_quota') {
        return decision;
      }
      throw new Error('quota yanıtı anlaşılamadı');
    },
  };
}
