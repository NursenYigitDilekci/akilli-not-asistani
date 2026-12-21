import type { RemoteEngine } from './outcomeMessage';
import type { ProcessorKind } from './processor';

/** Notların nerede ve neyle ayrıldığını dürüstçe anlatır (mock gerçek AI gibi sunulmaz; ADR-014). */
export function processingNotice(kind: ProcessorKind, engine: RemoteEngine | null): string {
  if (kind === 'mock') {
    return 'Geliştirme önizlemesi: kategorilere ayırma kural tabanlı bir simülasyondur, gerçek yapay zekâ değildir. Veriler yalnız bu cihazda kalır.';
  }
  const engineText =
    engine === 'claude'
      ? 'Claude yapay zekâsı kullanılıyor'
      : engine === 'mock'
        ? 'sunucu şu an simülasyon modunda; gerçek yapay zekâ değildir'
        : 'işleme motoru ilk işlemde gösterilir';
  return `Kategorilere ayırma güvenli sunucuda yapılır (${engineText}). Notlar cihazda kalır; işleme için yalnız giriş metni ve kategori adları gönderilir.`;
}

/** Kısa durum metni; simülasyon her zaman açıkça «simülasyon» der (ADR-014, ADR-017). */
export function processingStatusLabel(kind: ProcessorKind, engine: RemoteEngine | null): string {
  if (kind === 'mock') {
    return 'Simülasyon';
  }
  switch (engine) {
    case 'claude':
      return 'Claude ile ayrılıyor';
    case 'mock':
      return 'Sunucu simülasyonu';
    case null:
      return 'Güvenli sunucu';
  }
}

/** Gerçek AI kullanılmıyorsa true; ana ekranda küçük «Simülasyon» uyarısı bu durumda görünür. */
export function isSimulation(kind: ProcessorKind, engine: RemoteEngine | null): boolean {
  return kind === 'mock' || engine === 'mock';
}
