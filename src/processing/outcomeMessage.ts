import { failureReasonMessage, MAX_AUTO_ATTEMPTS } from '../domain/noteInput';
import type { ProcessOutcome } from './processingQueue';
import type { ProcessorKind } from './processor';

export type OutcomeMessage = { kind: 'info' | 'error'; text: string };

/** Ekranda işlemcinin türü; mock gerçek AI gibi sunulmaz. */
export function processorLabel(kind: ProcessorKind): string {
  switch (kind) {
    case 'mock':
      return 'simülasyon';
    case 'remote':
      return 'AI';
  }
}

/** Son işlem sonucunun kullanıcıya gösterilecek kısa açıklaması. Atılan sonuç için mesaj yok. */
export function outcomeMessage(
  outcome: ProcessOutcome | null,
  kind: ProcessorKind,
  maxAttempts: number = MAX_AUTO_ATTEMPTS,
): OutcomeMessage | null {
  if (outcome === null) {
    return null;
  }
  const label = processorLabel(kind);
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
    case 'discarded':
      return null;
  }
}
