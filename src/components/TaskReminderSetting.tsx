import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import { getSetting, setSetting } from '../data/settingsRepository';
import { REMINDER_HOURS } from '../domain/inboxReminder';
import {
  parseTaskReminderSettings,
  TASK_REMINDER_ENABLED_KEY,
  TASK_REMINDER_HOUR_KEY,
  type TaskReminderSettings,
} from '../domain/taskReminder';
import { expoTaskReminderApi, requestReminderPermission } from '../notifications/expoReminderApi';
import { syncTaskReminders } from '../notifications/taskReminderSync';
import { ChoiceGroup, SettingBox } from './ChoiceGroup';

const ON_OFF = [
  { value: 'off', label: 'Kapalı' },
  { value: 'on', label: 'Açık' },
] as const;

const HOURS = REMINDER_HOURS.map((hour) => ({
  value: hour,
  label: `${String(hour).padStart(2, '0')}:00`,
}));

/**
 * Görev tarihi hatırlatması ayarı: tarihi gelen görevler için günde bir özet bildirim. Açarken
 * bildirim izni istenir; izin yoksa kapalı kalır.
 */
export function TaskReminderSetting() {
  const db = useDatabase();
  const [settings, setSettings] = useState<TaskReminderSettings | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getSetting(db, TASK_REMINDER_ENABLED_KEY),
      getSetting(db, TASK_REMINDER_HOUR_KEY),
    ]).then(
      ([enabled, hour]) => !cancelled && setSettings(parseTaskReminderSettings(enabled, hour)),
      () => !cancelled && setSettings(parseTaskReminderSettings(null, null)),
    );
    return () => {
      cancelled = true;
    };
  }, [db]);

  async function save(next: TaskReminderSettings) {
    if (busy.current || settings === null) {
      return;
    }
    busy.current = true;
    const previous = settings;
    try {
      if (next.enabled && !previous.enabled && !(await requestReminderPermission())) {
        Alert.alert(
          'Bildirim izni yok',
          'Hatırlatma için telefon ayarlarından bu uygulamaya bildirim izni ver.',
        );
        return;
      }
      setSettings(next);
      await setSetting(db, TASK_REMINDER_ENABLED_KEY, next.enabled ? '1' : '0');
      await setSetting(db, TASK_REMINDER_HOUR_KEY, String(next.hour));
      await syncTaskReminders(db, expoTaskReminderApi);
    } catch {
      setSettings(previous);
      Alert.alert('Kaydedilemedi', 'Hatırlatma ayarı kaydedilemedi. Tekrar deneyin.');
    } finally {
      busy.current = false;
    }
  }

  const current = settings ?? parseTaskReminderSettings(null, null);
  return (
    <SettingBox
      title="Görev tarihi hatırlatması"
      hint="Tarihi gelen veya geçen görevin varsa o gün seçtiğin saatte tek bir bildirim gelir. Bildirimde görev metni yazmaz."
    >
      <ChoiceGroup
        options={ON_OFF}
        selected={current.enabled ? 'on' : 'off'}
        disabled={settings === null}
        onSelect={(value) => void save({ ...current, enabled: value === 'on' })}
      />
      {current.enabled && (
        <ChoiceGroup
          options={HOURS}
          selected={current.hour}
          disabled={settings === null}
          onSelect={(hour) => void save({ ...current, hour })}
        />
      )}
    </SettingBox>
  );
}
