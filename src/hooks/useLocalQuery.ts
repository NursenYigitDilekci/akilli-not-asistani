import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { subscribeDataChanged } from '../data/dataEvents';

import type { SqlExecutor } from '../data/database';
import { useDatabase } from '../data/DatabaseProvider';

export type QueryStatus = 'loading' | 'ready' | 'error';

/**
 * Yerel veritabanından veri okur. Ekran her odaklandığında yeniden yükler
 * (detay ekranından dönünce listeler güncel olur); değişiklikten sonra `reload` çağrılır.
 *
 * Arka planda veri değişirse (bulut eşitlemesi) de yeniden yüklenir.
 *
 * `load` sabit olmalıdır: modül düzeyinde bir fonksiyon ya da `useCallback` ile sarılmış.
 */
export function useLocalQuery<T>(load: (db: SqlExecutor) => Promise<T>, initial: T) {
  const db = useDatabase();
  const [data, setData] = useState<T>(initial);
  const [status, setStatus] = useState<QueryStatus>('loading');

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      load(db).then(
        (value) => {
          if (!cancelled) {
            setData(value);
            setStatus('ready');
          }
        },
        () => {
          if (!cancelled) {
            setStatus('error');
          }
        },
      );
      // Ekran odaktan çıkarsa geç gelen sonuç yok sayılır.
      return () => {
        cancelled = true;
      };
    }, [db, load]),
  );

  const reload = useCallback(async () => {
    try {
      setData(await load(db));
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [db, load]);

  useEffect(() => subscribeDataChanged(() => void reload()), [reload]);

  return { data, status, reload };
}
