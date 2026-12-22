import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isBlankNoteText } from '../domain/noteInput';

/** Yazmaya bu kadar ara verilince metin kaydedilir. */
export const AUTOSAVE_DELAY_MS = 700;

export type AutosaveStatus = 'idle' | 'saved' | 'failed';

/**
 * Metin alanını kendiliğinden kaydeder (ADR-027): yazmaya ara verince, alandan çıkınca, uygulama
 * arka plana geçince ve `flush` çağrılınca. Kayıtlar sıraya girer; hata olursa metin alanda kalır.
 * Boş metin hiçbir zaman kaydedilmez.
 *
 * `save` sabit olmalıdır (`useCallback`); kaydedemezse hata fırlatır.
 */
export function useAutosaveText(storedText: string, save: (text: string) => Promise<void>) {
  // null: kullanıcı metne dokunmadı, kayıtlı metin gösterilir.
  const [draft, setDraft] = useState<string | null>(null);
  // Bu düzenlemede en son kaydedilen metin; `storedText` ekran yenilenene kadar eski kalabilir.
  const [saved, setSaved] = useState<string | null>(null);
  const [status, setStatus] = useState<AutosaveStatus>('idle');

  const draftRef = useRef<string | null>(null);
  const savedRef = useRef<string | null>(null);
  const storedRef = useRef(storedText);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueRef = useRef<Promise<boolean>>(Promise.resolve(true));

  useEffect(() => {
    storedRef.current = storedText;
  }, [storedText]);

  /** Bekleyen değişikliği şimdi kaydeder; kaydedilecek bir şey yoksa da `true` döner. */
  const flush = useCallback((): Promise<boolean> => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    queueRef.current = queueRef.current.then(async () => {
      const text = draftRef.current;
      const base = savedRef.current ?? storedRef.current;
      if (text === null || isBlankNoteText(text) || text.trim() === base.trim()) {
        return true;
      }
      try {
        await save(text);
      } catch {
        setStatus('failed');
        return false;
      }
      savedRef.current = text;
      setSaved(text);
      setStatus('saved');
      return true;
    });
    return queueRef.current;
  }, [save]);

  const change = useCallback(
    (text: string) => {
      draftRef.current = text;
      setDraft(text);
      setStatus('idle');
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
    },
    [flush],
  );

  /** Düzenlemeyi bırakır ve kayıtlı metne döner; bekleyen kayıt da iptal olur. */
  const discard = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    draftRef.current = null;
    savedRef.current = null;
    setDraft(null);
    setSaved(null);
  }, []);

  /** Alandan çıkınca: kaydet, kayıtlı metni yeniden oku, sonra onu göster. */
  const finish = useCallback(
    async (reload: () => Promise<void>) => {
      const text = draftRef.current;
      if (text === null || !(await flush())) {
        return;
      }
      await reload();
      // Bu arada yeniden yazmaya başlandıysa düzenleme sürer.
      if (draftRef.current === text) {
        discard();
      }
    },
    [discard, flush],
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        void flush();
      }
    });
    return () => subscription.remove();
  }, [flush]);

  const text = draft ?? storedText;
  const blank = isBlankNoteText(text);
  const pending = draft !== null && !blank && draft.trim() !== (saved ?? storedText).trim();

  return { text, blank, pending, status, change, flush, finish, discard };
}
