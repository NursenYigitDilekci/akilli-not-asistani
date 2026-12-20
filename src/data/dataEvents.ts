/**
 * Arka planda (ör. bulut eşitlemesi) yerel veri değiştiğinde açık ekranların listeleri yeniden
 * yüklemesi için küçük bir yayın. Ekranlar `useLocalQuery` üzerinden otomatik dinler.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitDataChanged(): void {
  for (const listener of [...listeners]) {
    listener();
  }
}
