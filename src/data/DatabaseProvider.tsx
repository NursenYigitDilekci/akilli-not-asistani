import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { AppDatabase } from './database';
import { openExpoDatabase } from './expoDatabase';
import { migrate } from './schema';
import { databaseName, prepareTestDatabase, readTestRunId } from './testMode';

const DatabaseContext = createContext<AppDatabase | null>(null);

/** Hazır veritabanını döndürür. Yalnız DatabaseProvider içindeki bileşenlerde kullanılır. */
export function useDatabase(): AppDatabase {
  const db = useContext(DatabaseContext);
  if (db === null) {
    throw new Error('useDatabase, DatabaseProvider dışında kullanıldı.');
  }
  return db;
}

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; db: AppDatabase }
  | { kind: 'error' };

/**
 * Veritabanını açar ve şemayı günceller; hazır olana kadar içeriği göstermez.
 * Böylece hiçbir ekran yerel kayıt olmadan çalışıyormuş gibi davranamaz.
 */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let opened: AppDatabase | null = null;

    (async () => {
      try {
        const testRunId = readTestRunId();
        opened = await openExpoDatabase(databaseName(testRunId));
        await migrate(opened);
        if (testRunId !== null) {
          await prepareTestDatabase(opened, testRunId);
        }
        if (!cancelled) {
          setState({ kind: 'ready', db: opened });
        }
      } catch {
        // Hata ayrıntısı kullanıcı verisi içermez ama yine de loglanmaz; kullanıcıya tekrar deneme sunulur.
        if (!cancelled) {
          setState({ kind: 'error' });
        }
      }
    })();

    return () => {
      cancelled = true;
      void opened?.close();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ kind: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  if (state.kind === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (state.kind === 'error') {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Yerel veri deposu açılamadı.</Text>
        <Pressable onPress={retry} accessibilityRole="button" style={styles.button}>
          <Text style={styles.buttonText}>Tekrar dene</Text>
        </Pressable>
      </View>
    );
  }

  return <DatabaseContext.Provider value={state.db}>{children}</DatabaseContext.Provider>;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#ffffff',
  },
  errorText: {
    fontSize: 16,
    color: '#b91c1c',
    textAlign: 'center',
  },
  button: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: '#2563eb',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});
