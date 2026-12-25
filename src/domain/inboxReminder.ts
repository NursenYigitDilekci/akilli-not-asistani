import { formatTime, parseStoredInt } from './clockTime';

/**
 * Gelen Kutusu hatırlatması (BL-06, BL-21). Kullanıcı sıklığı, günü ve saati seçer; Gelen Kutusu boşsa bildirim
 * kurulmaz. Bildirim yereldir (sunucu yok) ve not metni içermez: kilit ekranında görünebilir.
 *
 * Uygulama kapalıyken kod çalışmaz; bu yüzden takvim uygulama arka plana geçerken ve ayar
 * değişince yeniden hesaplanır. Gelen Kutusu yalnız uygulama açıkken değiştiği için bu yeterlidir.
 */

export type ReminderFrequency = 'off' | 'daily' | 'weekly';

export type ReminderSettings = {
  frequency: ReminderFrequency;
  /** Haftalık hatırlatmanın günü; bildirim kütüphanesindeki gibi 1 = Pazar … 7 = Cumartesi. */
  weekday: number;
  /** Yerel saat. */
  hour: number;
  minute: number;
};

export const INBOX_REMINDER_FREQUENCY_KEY = 'inbox_reminder_frequency';
export const INBOX_REMINDER_HOUR_KEY = 'inbox_reminder_hour';
export const INBOX_REMINDER_MINUTE_KEY = 'inbox_reminder_minute';
export const INBOX_REMINDER_WEEKDAY_KEY = 'inbox_reminder_weekday';

export const DEFAULT_REMINDER_HOUR = 18;

export const DEFAULT_REMINDER_WEEKDAY = 1;

/** Hafta pazartesiyle başlar; değerler bildirim kütüphanesinin gün numaraları. */
export const REMINDER_WEEKDAYS = [
  { value: 2, label: 'Pzt', name: 'pazartesi' },
  { value: 3, label: 'Sal', name: 'salı' },
  { value: 4, label: 'Çar', name: 'çarşamba' },
  { value: 5, label: 'Per', name: 'perşembe' },
  { value: 6, label: 'Cum', name: 'cuma' },
  { value: 7, label: 'Cmt', name: 'cumartesi' },
  { value: 1, label: 'Paz', name: 'pazar' },
] as const;

export const INBOX_REMINDER_TITLE = 'Kategorisiz notlar';
export const INBOX_REMINDER_BODY = 'Yerleşmeyi bekleyen notların var. Bir göz atmak ister misin?';

/** Saklanan değerleri okur; bilinmeyen değer varsayılana döner (kapalı, pazar, 18:00). */
export function parseReminderSettings(
  frequency: string | null,
  hour: string | null,
  minute: string | null = null,
  weekday: string | null = null,
): ReminderSettings {
  const parsedFrequency: ReminderFrequency =
    frequency === 'daily' || frequency === 'weekly' ? frequency : 'off';
  return {
    frequency: parsedFrequency,
    weekday: parseStoredInt(weekday, 1, 7, DEFAULT_REMINDER_WEEKDAY),
    hour: parseStoredInt(hour, 0, 23, DEFAULT_REMINDER_HOUR),
    minute: parseStoredInt(minute, 0, 59, 0),
  };
}

export type ReminderTrigger =
  | { type: 'daily'; hour: number; minute: number }
  | { type: 'weekly'; weekday: number; hour: number; minute: number };

/** Kurulacak tetikleyici; kapalıysa veya Gelen Kutusu boşsa `null` (bildirim yok). */
export function reminderTrigger(
  settings: ReminderSettings,
  inboxCount: number,
): ReminderTrigger | null {
  if (settings.frequency === 'off' || inboxCount <= 0) {
    return null;
  }
  const { weekday, hour, minute } = settings;
  return settings.frequency === 'daily'
    ? { type: 'daily', hour, minute }
    : { type: 'weekly', weekday, hour, minute };
}

/** «Her gün 18:00», «Her pazar 09:00». */
export function reminderSummary(settings: ReminderSettings): string {
  const time = formatTime(settings.hour, settings.minute);
  const day = REMINDER_WEEKDAYS.find((item) => item.value === settings.weekday)?.name ?? 'pazar';
  switch (settings.frequency) {
    case 'off':
      return 'Kapalı';
    case 'daily':
      return `Her gün ${time}`;
    case 'weekly':
      return `Her ${day} ${time}`;
  }
}
