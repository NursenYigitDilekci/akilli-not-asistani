import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { ExportSetting } from '../components/ExportSetting';
import { InboxReminderSetting } from '../components/InboxReminderSetting';
import { LinkRow } from '../components/LinkRow';
import { ProcessingInfo } from '../components/ProcessingInfo';
import { ResurfaceSetting } from '../components/ResurfaceSetting';
import { SyncSetting } from '../components/SyncSetting';
import { TaskReminderSetting } from '../components/TaskReminderSetting';
import { ThemeSetting } from '../components/ThemeSetting';
import { getAiConsentAt } from '../data/consentRepository';
import { countTrash } from '../data/trashRepository';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { font, type Palette, spacing, useThemedStyles } from '../ui/theme';

/**
 * Ayarlar: hesap, gizlilik (AI onayı), görünüm, hatırlatmalar ve veri. Her ayar cihazda saklanır.
 */
export function SettingsScreen() {
  const styles = useThemedStyles(makeStyles);
  const { config, session } = useAuth();
  const consent = useLocalQuery<string | null>(getAiConsentAt, null);
  const trash = useLocalQuery<number>(countTrash, 0);
  const backend = config !== null;

  return (
    <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
      {backend && (
        <>
          <Text style={styles.heading} accessibilityRole="header">
            Hesap ve gizlilik
          </Text>
          <LinkRow
            title="Hesap"
            value={session !== null ? session.email : 'Giriş yapılmadı'}
            onPress={() => router.push('/account')}
          />
          <LinkRow
            title="AI'ya veri gönderimi"
            value={consent.data !== null ? 'Onay verildi' : 'Onay bekleniyor'}
            onPress={() => router.push('/consent')}
          />
          <SyncSetting />
        </>
      )}

      <Text style={styles.heading} accessibilityRole="header">
        Görünüm ve hatırlatmalar
      </Text>
      <ThemeSetting />
      <InboxReminderSetting />
      <TaskReminderSetting />
      <ResurfaceSetting />

      <Text style={styles.heading} accessibilityRole="header">
        Veri
      </Text>
      <ExportSetting />
      <LinkRow
        title="Çöp kutusu"
        value={trash.data === 0 ? 'Boş' : `${trash.data} not`}
        onPress={() => router.push('/trash')}
      />

      <Text style={styles.heading} accessibilityRole="header">
        Hakkında
      </Text>
      <LinkRow title="Nasıl kullanılır?" onPress={() => router.push('/help')} />
      <ProcessingInfo />
      <LinkRow title="Gizlilik politikası" onPress={() => router.push('/privacy')} />
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      padding: spacing.xl - 4,
      paddingBottom: spacing.xxl + 8,
    },
    heading: {
      marginTop: spacing.xl,
      fontSize: font.heading,
      fontWeight: '700',
      color: colors.text,
    },
  });
