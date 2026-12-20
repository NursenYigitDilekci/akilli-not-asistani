/**
 * Not işleme sözleşmesi (ADR-014, ADR-016).
 *
 * İşlemci, bir ham girişi ve kullanıcının kategorilerini alır; bağımsız notları ve her biri için
 * mevcut bir kategori kimliğini ya da «belirsiz» (null) döndürür. Mock ve güvenli backend
 * üzerinden gerçek AI adaptörü (`remote`) aynı sözleşmeyi uygular.
 *
 * İşlemcinin yanıtı güvenilmeyen girdidir: `process` bilerek `unknown` döndürür ve sonuç her zaman
 * `validateProcessorOutput` ile doğrulanır. Veri tipleri ve doğrulama backend ile ortak dosyadadır.
 */
import type { ProcessRequest } from '../../supabase/functions/_shared/noteContract';

export {
  MAX_NOTES_PER_INPUT,
  type ProcessorCategory,
  type ProcessRequest,
  type ValidatedNote,
  type ValidatedOutput,
} from '../../supabase/functions/_shared/noteContract';

/** `mock`: kural tabanlı simülasyon, gerçek AI değildir. `remote`: güvenli backend üzerinden AI. */
export type ProcessorKind = 'mock' | 'remote';

export interface NoteProcessor {
  readonly kind: ProcessorKind;
  /** İnternet gerektiriyor mu? (Bilgi amaçlı; hazır olma kontrolü kuyruğa ayrıca verilir.) */
  readonly requiresNetwork: boolean;
  /** Oturum açılmış olmalı mı? Gerektiren işlemci girişsizken çağrılmaz; girişler bekler (D-09). */
  readonly requiresSignIn: boolean;
  /** Tek çağrı için en uzun bekleme; aşılırsa zaman aşımı sayılır ve geç yanıt yok sayılır. */
  readonly timeoutMs: number;
  /**
   * Beklenen yanıt yapısı: `{ notes: [{ text: string, categoryId: string | null }] }`.
   * Hata (ör. servis erişilemez) durumunda Promise reddedilir. Oturum yok/izin yoksa
   * `ProcessorAuthError` ile reddedilir; bu deneme hakkı harcamaz.
   */
  process(request: ProcessRequest): Promise<unknown>;
}

/**
 * Oturum geçersiz (`signed_out`), hesap izinli değil (`forbidden`) veya günlük AI kotası doldu
 * (`quota`, BL-14). Deneme sayılmaz; giriş cihazda bekler.
 */
export class ProcessorAuthError extends Error {
  constructor(readonly reason: 'signed_out' | 'forbidden' | 'quota') {
    super(
      reason === 'signed_out' ? 'Oturum gerekli' : reason === 'forbidden' ? 'Hesabın izni yok' : 'Günlük kota doldu',
    );
    this.name = 'ProcessorAuthError';
  }
}
