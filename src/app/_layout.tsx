import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatabaseProvider } from '../data/DatabaseProvider';

/** Kök düzen: güvenli alan, yerel veritabanı ve ekran yığını (ADR-013). */
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <DatabaseProvider>
        <Stack screenOptions={{ headerBackTitle: 'Geri' }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="category/[id]" options={{ title: 'Kategori' }} />
          <Stack.Screen name="note/[id]" options={{ title: 'Not' }} />
        </Stack>
      </DatabaseProvider>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}
