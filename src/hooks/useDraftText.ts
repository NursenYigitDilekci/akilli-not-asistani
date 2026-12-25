import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { AppDatabase } from '../data/database';
import { getDraft, saveDraft } from '../data/draftRepository';
import { appendDictation } from '../voice/dictation';

/** Yazmaya bu kadar ara verilince taslak cihaza yazılır. */
export const DRAFT_DELAY_MS = 500;

/**
 * Yaz alanının metni (ADR-031): yazarken ve uygulama arka plana geçince cihaza taslak olarak
 * yazılır, açılışta geri gelir. Taslak kendiliğinden not olmaz; kaydetmek kullanıcının elindedir.
 */
export function useDraftText(db: AppDatabase) {
  const [text, setText] = useState('');
  const textRef = useRef('');
  // Kayıtlı taslak okunmadan yazılmaz; yoksa boş alan onu ezerdi.
  const loadedRef = useRef(false);
  const storedRef = useRef('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  /** Bekleyen taslağı şimdi yazar; önceki yazım bittikten sonra çözülür. Hata fırlatmaz. */
  const flush = useCallback((): Promise<void> => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    queueRef.current = queueRef.current.then(async () => {
      const value = textRef.current;
      if (!loadedRef.current || value === storedRef.current) {
        return;
      }
      try {
        await saveDraft(db, value);
        storedRef.current = value;
      } catch {
        // Metin alanda duruyor; sonraki değişiklikte yeniden denenir.
      }
    });
    return queueRef.current;
  }, [db]);

  useEffect(() => {
    let cancelled = false;
    getDraft(db).then(
      (stored) => {
        if (cancelled) {
          return;
        }
        loadedRef.current = true;
        storedRef.current = stored;
        if (stored.length > 0) {
          // Bu arada bağlantıyla metin geldiyse taslağın sonuna eklenir.
          setText((current) => (current.length === 0 ? stored : appendDictation(stored, current)));
        } else {
          void flush();
        }
      },
      () => {
        loadedRef.current = true;
      },
    );
    return () => {
      cancelled = true;
    };
  }, [db, flush]);

  useEffect(() => {
    textRef.current = text;
    timerRef.current = setTimeout(() => void flush(), DRAFT_DELAY_MS);
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [text, flush]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        void flush();
      }
    });
    return () => subscription.remove();
  }, [flush]);

  /** Giriş kaydedilince: kayıtlı taslak aynı transaction'da silindi, alan da boşalır. */
  const clear = useCallback(() => {
    storedRef.current = '';
    setText('');
  }, []);

  return { text, setText, flush, clear };
}
