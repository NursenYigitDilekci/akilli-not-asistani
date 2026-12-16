import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '../auth/AuthProvider';
import { DatabaseProvider } from '../data/DatabaseProvider';
import { ProcessingProvider } from '../processing/ProcessingProvider';

/** Kök düzen: güvenli alan, yerel veritabanı, giriş (P4), not işleme (mock veya güvenli sunucu) ve ekran yığını (ADR-013). */
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <DatabaseProvider>
        <AuthProvider>
          <ProcessingProvider>
            <Stack screenOptions={{ headerBackTitle: 'Geri' }}>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="category/[id]" options={{ title: 'Kategori' }} />
              <Stack.Screen name="note/[id]" options={{ title: 'Not' }} />
              <Stack.Screen name="account" options={{ title: 'Hesap' }} />
            </Stack>
          </ProcessingProvider>
        </AuthProvider>
      </DatabaseProvider>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}
