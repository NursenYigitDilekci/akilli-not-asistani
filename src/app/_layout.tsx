import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '../auth/AuthProvider';
import { DatabaseProvider } from '../data/DatabaseProvider';
import { ReminderKeeper } from '../notifications/ReminderKeeper';
import { UndoProvider } from '../components/UndoBar';
import { ThemeKeeper } from '../components/ThemeSetting';
import { ProcessingProvider } from '../processing/ProcessingProvider';
import { SyncProvider } from '../sync/SyncProvider';
import { useColors, useColorSchemeName } from '../ui/theme';

/** Kök düzen: güvenli alan, yerel veritabanı, giriş (P4), not işleme (mock veya güvenli sunucu) ve ekran yığını (ADR-013). */
export default function RootLayout() {
  const colors = useColors();
  const scheme = useColorSchemeName();
  // Başlıktaki sistem öğeleri (iOS «Geri» düğmesi) açık/koyu görünümünü gezinme temasından alır.
  const baseTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.border,
    },
  };
  return (
    <SafeAreaProvider>
      <DatabaseProvider>
        <ReminderKeeper />
        <ThemeKeeper />
        <AuthProvider>
          <ProcessingProvider>
            <SyncProvider>
              <ThemeProvider value={navigationTheme}>
                <UndoProvider>
                  <Stack
                    screenOptions={{
                      headerBackTitle: 'Geri',
                      headerTintColor: colors.accent,
                      headerTitleStyle: { color: colors.text },
                      headerStyle: { backgroundColor: colors.background },
                      headerShadowVisible: false,
                      contentStyle: { backgroundColor: colors.background },
                    }}
                  >
                    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                    <Stack.Screen name="categories" options={{ title: 'Kategoriler' }} />
                    <Stack.Screen name="category/[id]" options={{ title: 'Kategori' }} />
                    <Stack.Screen name="note/[id]" options={{ title: 'Not' }} />
                    <Stack.Screen name="account" options={{ title: 'Hesap' }} />
                    <Stack.Screen name="search" options={{ title: 'Ara' }} />
                    <Stack.Screen name="consent" options={{ title: 'Veri gönderimi' }} />
                    <Stack.Screen name="settings" options={{ title: 'Ayarlar' }} />
                    <Stack.Screen name="privacy" options={{ title: 'Gizlilik' }} />
                    <Stack.Screen name="help" options={{ title: 'Nasıl kullanılır?' }} />
                    <Stack.Screen name="auth-callback" options={{ title: 'Hesap' }} />
                  </Stack>
                </UndoProvider>
              </ThemeProvider>
            </SyncProvider>
          </ProcessingProvider>
        </AuthProvider>
      </DatabaseProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </SafeAreaProvider>
  );
}
