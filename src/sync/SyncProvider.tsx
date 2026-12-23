import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import type { AuthClient } from '../auth/authClient';
import { emitDataChanged } from '../data/dataEvents';
import { useDatabase } from '../data/DatabaseProvider';
import { readTestRunId } from '../data/testMode';
import { useProcessing } from '../processing/ProcessingProvider';
import { syncOnce, type SyncOutcome } from './syncEngine';
import { createSyncRemote } from './syncRemote';

/** Uygulama açıkken eşitleme aralığı (ön planda). */
const SYNC_INTERVAL_MS = 2 * 60 * 1000;

type SyncContextValue = {
  /** Eşitleme yapılabilir mi (sunucu yapılandırılmış)? */
  available: boolean;
  running: boolean;
  lastOutcome: SyncOutcome | null;
  /** Bir eşitleme turu başlatır; zaten çalışıyorsa sonrakini sıraya alır. */
  syncNow: () => Promise<SyncOutcome | null>;
};

const SyncContext = createContext<SyncContextValue | null>(null);

export function useSync(): SyncContextValue {
  const value = useContext(SyncContext);
  if (value === null) {
    throw new Error('useSync, SyncProvider dışında kullanıldı.');
  }
  return value;
}

/** Oturumdaki kullanıcının kimliği; eski oturumlarda kimlik yoksa belirteç yenilenerek alınır. */
export async function currentUserId(client: AuthClient): Promise<string | null> {
  const session = client.getSession();
  if (session === null) {
    return null;
  }
  if (session.userId !== undefined) {
    return session.userId;
  }
  await client.getAccessToken({ forceRefresh: true });
  return client.getSession()?.userId ?? null;
}

/**
 * Bulut eşitlemesi (BL-11, ADR-021). Kullanıcı Ayarlar'dan açtıysa çalışır: açılışta, ön plana
 * dönünce, not işlenince ve ön plandayken birkaç dakikada bir. Kapalıysa veya oturum yoksa hiçbir
 * istek atılmaz. Gelen değişiklikler yerel veritabanına yazılınca ekranlar yeniden yüklenir.
 */
export function SyncProvider({ children }: { children: ReactNode }) {
  const db = useDatabase();
  const { config, client, ready, session } = useAuth();
  const { state: processing } = useProcessing();
  const [running, setRunning] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<SyncOutcome | null>(null);
  const inFlight = useRef<Promise<SyncOutcome | null> | null>(null);
  const again = useRef(false);

  const remote = useMemo(
    () =>
      // Boş test modunda deneme notları hesaba karışmasın diye eşitleme hiç çalışmaz.
      config === null || client === null || readTestRunId() !== null
        ? null
        : createSyncRemote({
            supabaseUrl: config.supabaseUrl,
            anonKey: config.anonKey,
            getAccessToken: (options) => client.getAccessToken(options),
          }),
    [config, client],
  );

  const syncNow = useCallback(async (): Promise<SyncOutcome | null> => {
    if (remote === null || client === null || !ready) {
      return null;
    }
    if (inFlight.current !== null) {
      again.current = true;
      return inFlight.current;
    }
    const task = (async () => {
      setRunning(true);
      let outcome: SyncOutcome;
      do {
        again.current = false;
        outcome = await syncOnce({
          db,
          remote,
          getUserId: () => currentUserId(client),
          now: () => new Date().toISOString(),
        });
        if (outcome.kind === 'ok' && (outcome.pulled > 0 || outcome.merged > 0)) {
          emitDataChanged();
        }
      } while (again.current);
      setLastOutcome(outcome);
      setRunning(false);
      return outcome;
    })();
    inFlight.current = task;
    try {
      return await task;
    } finally {
      inFlight.current = null;
    }
  }, [db, remote, client, ready]);

  // Açılışta, girişte ve not işlendikçe.
  const signedIn = session !== null;
  useEffect(() => {
    if (signedIn) {
      void syncNow();
    }
  }, [syncNow, signedIn, processing.version]);

  // Ön plana dönünce ve ön plandayken belirli aralıklarla.
  useEffect(() => {
    if (remote === null) {
      return;
    }
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void syncNow();
      }
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        void syncNow();
      }
    }, SYNC_INTERVAL_MS);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [remote, syncNow]);

  const value = useMemo(
    () => ({ available: remote !== null, running, lastOutcome, syncNow }),
    [remote, running, lastOutcome, syncNow],
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
