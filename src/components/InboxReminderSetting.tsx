import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import { getSetting, setSetting } from '../data/settingsRepository';
import {
  INBOX_REMINDER_FREQUENCY_KEY,
  INBOX_REMINDER_HOUR_KEY,
  parseReminderSettings,
  REMINDER_HOURS,
  type ReminderFrequency,
  type ReminderSettings,
} from '../domain/inboxReminder';
import { expoReminderApi, requestReminderPermission } from '../notifications/expoReminderApi';
import { syncInboxReminder } from '../notifications/inboxReminderSync';
import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

const FREQUENCIES: { value: ReminderFrequency; label: string }[] = [
  { value: 'off', label: 'Kapalı' },
  { value: 'daily', label: 'Her gün' },
  { value: 'weekly', label: 'Pazar' },
];

/**
 * Gelen Kutusu hatırlatması ayarı (BL-06): sıklık ve saat. Açarken bildirim izni istenir; izin
 * yoksa ayar kapalı kalır. Gelen Kutusu boşsa bildirim kurulmaz.
 */
export function InboxReminderSetting() {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getSetting(db, INBOX_REMINDER_FREQUENCY_KEY),
      getSetting(db, INBOX_REMINDER_HOUR_KEY),
    ]).then(
      ([frequency, hour]) => !cancelled && setSettings(parseReminderSettings(frequency, hour)),
      () => !cancelled && setSettings(parseReminderSettings(null, null)),
    );
    return () => {
      cancelled = true;
    };
  }, [db]);

  async function save(next: ReminderSettings) {
    if (busyRef.current || settings === null) {
      return;
    }
    busyRef.current = true;
    const previous = settings;
    try {
      if (next.frequency !== 'off' && previous.frequency === 'off') {
        const granted = await requestReminderPermission();
        if (!granted) {
          Alert.alert(
            'Bildirim izni yok',
            'Hatırlatma için telefon ayarlarından bu uygulamaya (Expo Go) bildirim izni ver.',
          );
          return;
        }
      }
      setSettings(next);
      await setSetting(db, INBOX_REMINDER_FREQUENCY_KEY, next.frequency);
      await setSetting(db, INBOX_REMINDER_HOUR_KEY, String(next.hour));
      await syncInboxReminder(db, expoReminderApi);
    } catch {
      setSettings(previous);
      Alert.alert('Kaydedilemedi', 'Hatırlatma ayarı kaydedilemedi. Tekrar dene.');
    } finally {
      busyRef.current = false;
    }
  }

  const current = settings ?? parseReminderSettings(null, null);

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Gelen Kutusu hatırlatması</Text>
      <Text style={styles.hint}>
        Gelen Kutusu’nda not varsa seçtiğin saatte bildirim gelir. Bildirimde not metni yazmaz.
      </Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {FREQUENCIES.map((option) => (
          <Choice
            key={option.value}
            label={option.label}
            selected={current.frequency === option.value}
            disabled={settings === null}
            onPress={() => void save({ ...current, frequency: option.value })}
          />
        ))}
      </View>
      {current.frequency !== 'off' && (
        <View style={styles.row} accessibilityRole="radiogroup">
          {REMINDER_HOURS.map((hour) => (
            <Choice
              key={hour}
              label={`${String(hour).padStart(2, '0')}:00`}
              selected={current.hour === hour}
              disabled={settings === null}
              onPress={() => void save({ ...current, hour })}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function Choice({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.choice,
        selected && styles.choiceSelected,
        pressed && styles.dimmed,
      ]}
    >
      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    box: {
      marginTop: spacing.lg,
      padding: spacing.lg,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    title: {
      fontSize: font.body,
      fontWeight: '600',
      color: colors.text,
    },
    hint: {
      marginTop: 2,
      fontSize: font.caption,
      color: colors.textMuted,
    },
    row: {
      marginTop: spacing.md,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    choice: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    choiceSelected: {
      borderColor: colors.accent,
      backgroundColor: colors.successSoft,
    },
    choiceText: {
      fontSize: font.small,
      color: colors.text,
    },
    choiceTextSelected: {
      color: colors.accent,
      fontWeight: '700',
    },
  });
