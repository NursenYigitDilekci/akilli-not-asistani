import { randomUUID } from 'expo-crypto';
import * as Network from 'expo-network';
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
import { hasAiConsent } from '../data/consentRepository';
import { emitDataChanged } from '../data/dataEvents';
import { useDatabase } from '../data/DatabaseProvider';
import { purgeProcessedInputs } from '../data/noteInputRepository';
import { purgeTrash } from '../data/trashRepository';
import { PROCESSED_RAW_TEXT_RETENTION_DAYS } from '../domain/noteInput';
import { createMockProcessor } from './mockProcessor';
import type { RemoteEngine } from './outcomeMessage';
import { createProcessingQueue, type ProcessingQueue, type QueueState } from './processingQueue';
import type { NoteProcessor } from './processor';
import { createRemoteProcessor } from './remoteProcessor';

type ProcessingContextValue = {
  state: QueueState;
  /** Sunucunun son bildirdiği motor (yalnız uzak işlemcide). */
  engine: RemoteEngine | null;
  /** Bekleyen girişlerin işlenmesini tetikler (kayıttan sonra, ekran odaklanınca). */
  run: () => void;
};

const ProcessingContext = createContext<ProcessingContextValue | null>(null);

export function useProcessing(): ProcessingContextValue {
  const value = useContext(ProcessingContext);
  if (value === null) {
    throw new Error('useProcessing, ProcessingProvider dışında kullanıldı.');
  }
  return value;
}

/** Bağlantı ve internete erişim; belirsizse bağlı kabul edilir (istek hatası denemeye düşer). */
async function isOnline(): Promise<boolean> {
  const state = await Network.getNetworkStateAsync();
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/**
 * Uygulama açıkken bekleyen girişleri işler (ADR-004: yalnız uygulama çalışırken).
 * Backend yapılandırılmışsa güvenli sunucu (ADR-016), değilse yerel deterministik mock (ADR-014).
 * Açılışta önce süresi dolan işlenmiş ham metinler silinir (D-07), sonra kuyruk çalışır; uygulama
 * ön plana dönünce, bağlantı gelince ve giriş yapılınca da tetiklenir.
 */
export function ProcessingProvider({ children }: { children: ReactNode }) {
  const db = useDatabase();
  const auth = useAuth();
  const { config, client: authClient, ready: authReady } = auth;
  const signedIn = auth.session !== null;
  const [engine, setEngine] = useState<RemoteEngine | null>(null);
  const queueRef = useRef<ProcessingQueue | null>(null);

  const processor = useMemo<NoteProcessor>(() => {
    if (config === null || authClient === null) {
      return createMockProcessor();
    }
    return createRemoteProcessor({
      processUrl: config.processUrl,
      anonKey: config.anonKey,
      getAccessToken: (options) => authClient.getAccessToken(options),
      onEngine: setEngine,
    });
  }, [config, authClient]);

  const [state, setState] = useState<QueueState>(() => ({
    processorKind: processor.kind,
    processingId: null,
    offline: false,
    blocked: null,
    lastOutcome: null,
    version: 0,
  }));

  useEffect(() => {
    if (!authReady) {
      return;
    }
    const queue = createProcessingQueue({
      db,
      processor,
      now: () => new Date().toISOString(),
      newId: randomUUID,
      onChange: setState,
      isOnline,
      isSignedIn: async () => authClient !== null && authClient.getSession() !== null,
      // Yalnız veri cihaz dışına (sunucu → AI sağlayıcısı) gidiyorsa onay sorulur (BL-13).
      ...(processor.kind === 'remote' ? { hasConsent: () => hasAiConsent(db) } : {}),
    });
    queueRef.current = queue;

    void (async () => {
      try {
        await purgeProcessedInputs(
          db,
          new Date().toISOString(),
          PROCESSED_RAW_TEXT_RETENTION_DAYS,
        );
        await purgeTrash(db, new Date());
      } catch {
        // Temizlik bir sonraki açılışta tekrar denenir; not alma etkilenmez.
      }
      await queue.run();
    })();

    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void queue.run();
      }
    });
    const network = processor.requiresNetwork
      ? Network.addNetworkStateListener((event) => {
          if (event.isConnected !== false && event.isInternetReachable !== false) {
            void queue.run();
          }
        })
      : null;

    return () => {
      appState.remove();
      network?.remove();
      queue.dispose();
      queueRef.current = null;
    };
  }, [db, processor, authClient, authReady]);

  // Bir giriş işlenince açık olan her ekran listesini yeniler (sekmeler arka planda da açık kalır).
  const { version } = state;
  useEffect(() => {
    if (version > 0) {
      emitDataChanged();
    }
  }, [version]);

  // Giriş/çıkışta bekleyen girişler yeniden değerlendirilir.
  useEffect(() => {
    void queueRef.current?.run();
  }, [signedIn]);

  const run = useCallback(() => {
    void queueRef.current?.run();
  }, []);

  const value = useMemo(() => ({ state, engine, run }), [state, engine, run]);

  return <ProcessingContext.Provider value={value}>{children}</ProcessingContext.Provider>;
}
