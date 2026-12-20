import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, FeedbackText } from '../components/Buttons';
import { getAiConsentAt, setAiConsent } from '../data/consentRepository';
import { useDatabase } from '../data/DatabaseProvider';
import { AI_CONSENT_ITEMS } from '../domain/aiConsent';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { useProcessing } from '../processing/ProcessingProvider';
import { font, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

function formatDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/**
 * Veri gönderim onayı (BL-13). Ne gönderildiğini, kime gittiğini ve neyin cihazda kaldığını açıkça
 * gösterir; onay verilene kadar girişler cihazda bekler. Onay her zaman geri alınabilir.
 */
export function ConsentScreen() {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const { run } = useProcessing();
  const consent = useLocalQuery<string | null>(getAiConsentAt, null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = consent.reload;

  const change = useCallback(
    async (give: boolean) => {
      if (busy) {
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await setAiConsent(db, give ? new Date().toISOString() : null);
        await reload();
        run();
        if (give && router.canGoBack()) {
          router.back();
        }
      } catch {
        setError('Kaydedilemedi. Lütfen tekrar deneyin.');
      } finally {
        setBusy(false);
      }
    },
    [busy, db, reload, run],
  );

  return (
    <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
      <Text style={styles.lead}>
        Yazdıklarını kategorilere ayırmak için uygulama, girişini güvenli sunucumuz üzerinden
        Anthropic’in Claude yapay zekâsına gönderir.
      </Text>

      <Text style={styles.heading} accessibilityRole="header">
        Gönderilenler
      </Text>
      {AI_CONSENT_ITEMS.map((item) => (
        <Text key={item} style={styles.item}>
          • {item}
        </Text>
      ))}

      <Text style={styles.heading} accessibilityRole="header">
        Gönderilmeyenler
      </Text>
      <Text style={styles.item}>• Not veritabanın: notlar bu cihazda kalır (eşitlemeyi açmadıysan).</Text>
      <Text style={styles.item}>• Konumun, rehberin, cihaz kimliğin.</Text>

      <Text style={styles.heading} accessibilityRole="header">
        Nasıl korunur
      </Text>
      <Text style={styles.item}>
        • AI anahtarı yalnız sunucuda durur; istek yalnız senin oturumunla kabul edilir.
      </Text>
      <Text style={styles.item}>• Sunucu kayıtlarında not metni ve e-posta tutulmaz.</Text>
      <Text style={styles.item}>
        • Anthropic’in ticari koşullarına göre API ile gönderilen veriler model eğitiminde
        kullanılmaz. Saklama süreleri için Anthropic’in gizlilik politikasına bakabilirsin.
      </Text>

      <View style={styles.status}>
        <Text style={styles.statusText}>
          {consent.data === null
            ? 'Henüz onay vermedin. Girişlerin cihazda bekliyor.'
            : `Onay verdin (${formatDate(consent.data)}).`}
        </Text>
      </View>

      {consent.data === null ? (
        <Button
          label={busy ? 'Kaydediliyor…' : 'Onaylıyorum, gönderilsin'}
          onPress={() => void change(true)}
          disabled={busy || consent.status === 'loading'}
        />
      ) : (
        <Button
          label={busy ? 'Kaydediliyor…' : 'Onayı geri al'}
          variant="danger"
          onPress={() => void change(false)}
          disabled={busy}
          accessibilityHint="Bundan sonra girişler AI'ya gönderilmez, cihazda bekler"
        />
      )}
      {error !== null && <FeedbackText kind="error" text={error} />}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      padding: spacing.xl - 4,
      paddingBottom: spacing.xxl,
    },
    lead: {
      fontSize: font.body,
      lineHeight: 22,
      color: colors.text,
    },
    heading: {
      marginTop: spacing.xl,
      marginBottom: spacing.xs,
      fontSize: font.heading,
      fontWeight: '700',
      color: colors.text,
    },
    item: {
      marginTop: spacing.xs,
      fontSize: font.small,
      lineHeight: 20,
      color: colors.text,
    },
    status: {
      marginTop: spacing.xl,
      padding: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
    },
    statusText: {
      fontSize: font.small,
      color: colors.textMuted,
    },
  });
