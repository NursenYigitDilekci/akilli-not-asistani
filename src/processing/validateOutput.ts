/**
 * Yanıt doğrulayıcı. Tek kaynak backend ile ortak sözleşme dosyasıdır (ADR-016); mobil uygulama
 * ve Edge Function aynı kuralları kullanır.
 */
export { validateProcessorOutput } from '../../supabase/functions/_shared/noteContract';
