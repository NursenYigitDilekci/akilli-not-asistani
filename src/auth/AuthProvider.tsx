import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { createAuthClient, type AuthClient, type Session } from './authClient';
import { readBackendConfig, type BackendConfig } from './config';
import { secureSessionStore } from './secureSessionStore';

type AuthContextValue = {
  /** Backend yapılandırılmamışsa null: uygulama yerel simülasyonla çalışır. */
  config: BackendConfig | null;
  client: AuthClient | null;
  session: Session | null;
  /** Kayıtlı oturum yüklendi mi? */
  ready: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (value === null) {
    throw new Error('useAuth, AuthProvider dışında kullanıldı.');
  }
  return value;
}

/**
 * Tek izinli hesapla giriş (ADR-009, ADR-016). Giriş yalnız gerçek AI işlemesi için gerekir;
 * girişsiz de not alınır (D-09).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [config] = useState(() => readBackendConfig());
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(config === null);

  const client = useMemo(
    () =>
      config === null
        ? null
        : createAuthClient({
            supabaseUrl: config.supabaseUrl,
            anonKey: config.anonKey,
            store: secureSessionStore,
            onChange: setSession,
          }),
    [config],
  );

  useEffect(() => {
    if (client === null) {
      return;
    }
    void client.init().finally(() => setReady(true));
  }, [client]);

  const value = useMemo(() => ({ config, client, session, ready }), [config, client, session, ready]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
