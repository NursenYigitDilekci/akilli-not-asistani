import { randomUUID } from 'expo-crypto';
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

import { useDatabase } from '../data/DatabaseProvider';
import { createMockProcessor } from './mockProcessor';
import { createProcessingQueue, type ProcessingQueue, type QueueState } from './processingQueue';

type ProcessingContextValue = {
  state: QueueState;
  /** Bekleyen girişlerin işlenmesini tetikler (kayıttan sonra, ekran odaklanınca). */
  run: () => void;
};

const ProcessingContext = createContext<ProcessingContextValue | null>(null);

const INITIAL_STATE: QueueState = {
  processorKind: 'mock',
  processingId: null,
  failedIds: new Set(),
  lastOutcome: null,
  version: 0,
};

export function useProcessing(): ProcessingContextValue {
  const value = useContext(ProcessingContext);
  if (value === null) {
    throw new Error('useProcessing, ProcessingProvider dışında kullanıldı.');
  }
  return value;
}

/**
 * Uygulama açıkken bekleyen girişleri işler (ADR-004: yalnız uygulama çalışırken).
 * P2'de işlemci deterministik mock'tur (ADR-014); P4'te güvenli backend adaptörü gelir.
 * Açılışta ve uygulama ön plana dönünce de tetiklenir.
 */
export function ProcessingProvider({ children }: { children: ReactNode }) {
  const db = useDatabase();
  const [state, setState] = useState<QueueState>(INITIAL_STATE);
  const queueRef = useRef<ProcessingQueue | null>(null);

  useEffect(() => {
    const queue = createProcessingQueue({
      db,
      processor: createMockProcessor(),
      now: () => new Date().toISOString(),
      newId: randomUUID,
      onChange: setState,
    });
    queueRef.current = queue;
    void queue.run();

    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void queue.run();
      }
    });

    return () => {
      subscription.remove();
      queue.dispose();
      queueRef.current = null;
    };
  }, [db]);

  const run = useCallback(() => {
    void queueRef.current?.run();
  }, []);

  const value = useMemo(() => ({ state, run }), [state, run]);

  return <ProcessingContext.Provider value={value}>{children}</ProcessingContext.Provider>;
}
