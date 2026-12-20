import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider } from "../auth/AuthProvider";
import { DatabaseProvider } from "../data/DatabaseProvider";
import { ReminderKeeper } from "../notifications/ReminderKeeper";
import { ThemeKeeper } from "../components/ThemeSetting";
import { ProcessingProvider } from "../processing/ProcessingProvider";
import { SyncProvider } from "../sync/SyncProvider";
import { useColors, useColorSchemeName } from "../ui/theme";

/** Kök düzen: güvenli alan, yerel veritabanı, giriş (P4), not işleme (mock veya güvenli sunucu) ve ekran yığını (ADR-013). */
export default function RootLayout() {
  const colors = useColors();
  const scheme = useColorSchemeName();
  return (
    <SafeAreaProvider>
      <DatabaseProvider>
        <ReminderKeeper />
        <ThemeKeeper />
        <AuthProvider>
          <ProcessingProvider>
            <SyncProvider>
              <Stack
                screenOptions={{
                  headerBackTitle: "Geri",
                  headerTintColor: colors.accent,
                  headerTitleStyle: { color: colors.text },
                  headerStyle: { backgroundColor: colors.background },
                  headerShadowVisible: false,
                  contentStyle: { backgroundColor: colors.background },
                }}
              >
                <Stack.Screen name="index" options={{ headerShown: false }} />
                <Stack.Screen
                  name="categories"
                  options={{ title: "Kategoriler" }}
                />
                <Stack.Screen
                  name="category/[id]"
                  options={{ title: "Kategori" }}
                />
                <Stack.Screen name="note/[id]" options={{ title: "Not" }} />
                <Stack.Screen name="account" options={{ title: "Hesap" }} />
                <Stack.Screen name="search" options={{ title: "Ara" }} />
                <Stack.Screen
                  name="consent"
                  options={{ title: "Veri gönderimi" }}
                />
                <Stack.Screen name="settings" options={{ title: "Ayarlar" }} />
                <Stack.Screen name="privacy" options={{ title: "Gizlilik" }} />
                <Stack.Screen
                  name="auth-callback"
                  options={{ title: "Hesap" }}
                />
              </Stack>
            </SyncProvider>
          </ProcessingProvider>
        </AuthProvider>
      </DatabaseProvider>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
    </SafeAreaProvider>
  );
}
