/**
 * Not işleme sözleşmesi (ADR-014).
 *
 * İşlemci, bir ham girişi ve kullanıcının kategorilerini alır; bağımsız notları ve her biri için
 * mevcut bir kategori kimliğini ya da «belirsiz» (null) döndürür. Mock (P2) ve ileride HTTP/gerçek AI
 * adaptörü (P4) aynı sözleşmeyi uygular.
 *
 * İşlemcinin yanıtı güvenilmeyen girdidir: `process` bilerek `unknown` döndürür ve sonuç her zaman
 * `validateProcessorOutput` ile doğrulanır. Mock da aynı yoldan geçer; böylece doğrulama gerçek
 * sağlayıcı gelmeden test edilir.
 */

/** İşlemciye gönderilen kategori. Gelen Kutusu gönderilmez; belirsiz not `null` ile döner. */
export type ProcessorCategory = {
  id: string;
  name: string;
};

export type ProcessRequest = {
  inputId: string;
  rawText: string;
  categories: readonly ProcessorCategory[];
};

/** `mock`: kural tabanlı simülasyon, gerçek AI değildir. `remote`: güvenli backend üzerinden AI (P4). */
export type ProcessorKind = 'mock' | 'remote';

export interface NoteProcessor {
  readonly kind: ProcessorKind;
  /** İnternet gerektiriyor mu? Gerektiren işlemci çevrimdışıyken çağrılmaz, deneme hakkı harcanmaz (D-02). */
  readonly requiresNetwork: boolean;
  /** Tek çağrı için en uzun bekleme; aşılırsa zaman aşımı sayılır ve geç yanıt yok sayılır. */
  readonly timeoutMs: number;
  /**
   * Beklenen yanıt yapısı: `{ notes: [{ text: string, categoryId: string | null }] }`.
   * Hata (ör. servis erişilemez) durumunda Promise reddedilir.
   */
  process(request: ProcessRequest): Promise<unknown>;
}

/** Doğrulanmış tek not. `categoryId === null` → Gelen Kutusu. */
export type ValidatedNote = {
  text: string;
  categoryId: string | null;
};

export type ValidatedOutput =
  | { ok: true; notes: ValidatedNote[] }
  | { ok: false; error: 'malformed' };

/** Bir yanıttan kabul edilen en fazla not sayısı; fazlası bozuk yanıt sayılır. */
export const MAX_NOTES_PER_INPUT = 20;
