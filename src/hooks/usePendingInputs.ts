import { useCallback, useEffect, useState } from 'react';

import { useDatabase } from '../data/DatabaseProvider';
import { listPendingInputs } from '../data/noteInputRepository';
import type { NoteInput } from '../domain/noteInput';

/** Bekleyen girişleri yerel veritabanından okur; değişiklikten sonra `reload` ile yenilenir. */
export function usePendingInputs() {
  const db = useDatabase();
  const [inputs, setInputs] = useState<NoteInput[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);

  // İlk yükleme: ekran kapanırsa geç gelen sonuç yok sayılır.
  useEffect(() => {
    let cancelled = false;
    listPendingInputs(db).then(
      (rows) => {
        if (!cancelled) {
          setInputs(rows);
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
  }, [db]);

  const reload = useCallback(async () => {
    try {
      setInputs(await listPendingInputs(db));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [db]);

  return { inputs, loadFailed, reload };
}
