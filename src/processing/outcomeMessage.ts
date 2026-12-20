import { failureReasonMessage, MAX_AUTO_ATTEMPTS } from '../domain/noteInput';
import type { BlockReason, ProcessOutcome } from './processingQueue';
import type { ProcessorKind } from './processor';

export type OutcomeMessage = { kind: 'info' | 'error'; text: string };

/** Sunucunun bildirdiği işleme motoru: gerçek AI (`claude`) veya sunucudaki test simülasyonu (`mock`). */
export type RemoteEngine = 'claude' | 'mock';

/**
 * Ekranda işlemcinin etiketi; mock hiçbir zaman gerçek AI gibi sunulmaz. Uzak işlemcide motor
 * henüz bilinmiyorsa (ilk yanıt gelmeden) yalnız «sunucu» denir.
 */
export function processorLabel(kind: ProcessorKind, engine: RemoteEngine | null = null): string {
  if (kind === 'mock') {
    return 'simülasyon';
  }
  switch (engine) {
    case 'claude':
      return 'AI';
    case 'mock':
      return 'sunucu simülasyonu';
    case null:
      return 'sunucu';
  }
}

/** Girişlerin neden beklediğini anlatan kısa metin. */
export function blockedMessage(reason: BlockReason): string {
  switch (reason) {
    case 'signed_out':
      return 'Gerçek AI işleme için giriş yapın; notlarınız bu arada cihazda bekliyor.';
    case 'forbidden':
      return 'Bu hesabın sunucuyu kullanma izni yok; girişler cihazda bekliyor.';
    case 'consent':
      return 'Girişlerin AI ile ayrılması için önce veri gönderimine onay ver; o zamana kadar cihazda bekler.';
    case 'quota':
      return 'Bugünkü AI kullanım sınırına ulaşıldı. Girişlerin cihazda bekliyor; yarın kendiliğinden işlenir.';
  }
}

/** Engel kartındaki bağlantı: hedef ekran ve metni. */
export function blockedAction(
  reason: BlockReason,
): { href: '/account' | '/consent'; label: string } | null {
  switch (reason) {
    case 'signed_out':
      return { href: '/account', label: 'Giriş yap' };
    case 'forbidden':
      return { href: '/account', label: 'Hesabı değiştir' };
    case 'consent':
      return { href: '/consent', label: 'Gönderilen veriyi gör ve onayla' };
    case 'quota':
      return null;
  }
}

/** Son işlem sonucunun kullanıcıya gösterilecek kısa açıklaması. Atılan sonuç için mesaj yok. */
export function outcomeMessage(
  outcome: ProcessOutcome | null,
  label: string,
  maxAttempts: number = MAX_AUTO_ATTEMPTS,
): OutcomeMessage | null {
  if (outcome === null) {
    return null;
  }
  switch (outcome.kind) {
    case 'applied': {
      const inbox = outcome.inInbox > 0 ? ` (${outcome.inInbox} tanesi Gelen Kutusu'nda)` : '';
      return {
        kind: 'info',
        text: `Son işlem (${label}): ${outcome.created} not oluşturuldu${inbox}.`,
      };
    }
    case 'retrying':
      return {
        kind: 'error',
        text: `Son işlem (${label}): ${failureReasonMessage(outcome.reason)} Deneme ${outcome.attemptCount}/${maxAttempts}; kısa süre sonra tekrar denenecek.`,
      };
    case 'failed':
      return {
        kind: 'error',
        text: `Son işlem (${label}): ${failureReasonMessage(outcome.reason)} Giriş «İşlenemedi» olarak bekliyor; tekrar deneyebilir veya not olarak kaydedebilirsiniz.`,
      };
    case 'blocked':
      return { kind: 'error', text: blockedMessage(outcome.reason) };
    case 'discarded':
      return null;
  }
}
