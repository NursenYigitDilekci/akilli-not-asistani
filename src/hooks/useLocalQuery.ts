import { useCallback, useEffect, useState } from 'react';

import type { SqlExecutor } from '../data/database';
import { useDatabase } from '../data/DatabaseProvider';

/**
 * Yerel veritabanından liste okur; değişiklikten sonra `reload` ile yenilenir.
 * `load` modül düzeyinde sabit bir fonksiyon olmalıdır (her render'da yeniden oluşturulmamalı).
 */
export function useLocalQuery<T>(load: (db: SqlExecutor) => Promise<T[]>) {
  const db = useDatabase();
  const [data, setData] = useState<T[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);

  // İlk yükleme: ekran kapanırsa geç gelen sonuç yok sayılır.
  useEffect(() => {
    let cancelled = false;
    load(db).then(
      (rows) => {
        if (!cancelled) {
          setData(rows);
          setLoadFailed(false);
        }
      },
      () => {
        if (!cancelled) {
          setLoadFailed(true);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [db, load]);

  const reload = useCallback(async () => {
    try {
      setData(await load(db));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [db, load]);

  return { data, loadFailed, reload };
}
