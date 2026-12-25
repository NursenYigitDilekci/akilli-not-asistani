import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import { getSetting, setSetting } from '../data/settingsRepository';
import {
  INBOX_REMINDER_FREQUENCY_KEY,
  INBOX_REMINDER_HOUR_KEY,
  INBOX_REMINDER_MINUTE_KEY,
  INBOX_REMINDER_WEEKDAY_KEY,
  parseReminderSettings,
  REMINDER_WEEKDAYS,
  type ReminderFrequency,
  type ReminderSettings,
} from '../domain/inboxReminder';
import { expoReminderApi, requestReminderPermission } from '../notifications/expoReminderApi';
import { syncInboxReminder } from '../notifications/inboxReminderSync';
import { ChoiceGroup, SettingBox } from './ChoiceGroup';
import { TimeField } from './TimeField';

const FREQUENCIES: { value: ReminderFrequency; label: string }[] = [
  { value: 'off', label: 'Kapalı' },
  { value: 'daily', label: 'Her gün' },
  { value: 'weekly', label: 'Haftada bir' },
];

/**
 * Gelen Kutusu hatırlatması ayarı (BL-06, BL-21): sıklık, gün ve saat. Açarken bildirim izni
 * istenir; izin yoksa ayar kapalı kalır. Gelen Kutusu boşsa bildirim kurulmaz.
 */
export function InboxReminderSetting() {
  const db = useDatabase();
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getSetting(db, INBOX_REMINDER_FREQUENCY_KEY),
      getSetting(db, INBOX_REMINDER_HOUR_KEY),
      getSetting(db, INBOX_REMINDER_MINUTE_KEY),
      getSetting(db, INBOX_REMINDER_WEEKDAY_KEY),
    ]).then(
      (values) => !cancelled && setSettings(parseReminderSettings(...values)),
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
      await setSetting(db, INBOX_REMINDER_WEEKDAY_KEY, String(next.weekday));
      await setSetting(db, INBOX_REMINDER_HOUR_KEY, String(next.hour));
      await setSetting(db, INBOX_REMINDER_MINUTE_KEY, String(next.minute));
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
    <SettingBox
      title="Kategorisiz not hatırlatması"
      hint="Kategorisi olmayan not varsa seçtiğin saatte bildirim gelir. Bildirimde not metni yazmaz."
    >
      <ChoiceGroup
        options={FREQUENCIES}
        selected={current.frequency}
        disabled={settings === null}
        onSelect={(frequency) => void save({ ...current, frequency })}
      />
      {current.frequency === 'weekly' && (
        <ChoiceGroup
          options={REMINDER_WEEKDAYS}
          selected={current.weekday}
          onSelect={(weekday) => void save({ ...current, weekday })}
        />
      )}
      {current.frequency !== 'off' && (
        <TimeField
          hour={current.hour}
          minute={current.minute}
          onChange={(hour, minute) => void save({ ...current, hour, minute })}
        />
      )}
    </SettingBox>
  );
}
