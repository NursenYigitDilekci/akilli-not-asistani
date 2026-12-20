/**
 * Gelen Kutusu hatırlatması (BL-06). Kullanıcı sıklığı ve saati seçer; Gelen Kutusu boşsa bildirim
 * kurulmaz. Bildirim yereldir (sunucu yok) ve not metni içermez: kilit ekranında görünebilir.
 *
 * Uygulama kapalıyken kod çalışmaz; bu yüzden takvim uygulama arka plana geçerken ve ayar
 * değişince yeniden hesaplanır. Gelen Kutusu yalnız uygulama açıkken değiştiği için bu yeterlidir.
 */

export type ReminderFrequency = 'off' | 'daily' | 'weekly';

export type ReminderSettings = {
  frequency: ReminderFrequency;
  /** 0–23, yerel saat; dakika her zaman 00. */
  hour: number;
};

export const INBOX_REMINDER_FREQUENCY_KEY = 'inbox_reminder_frequency';
export const INBOX_REMINDER_HOUR_KEY = 'inbox_reminder_hour';

/** Seçilebilir saatler. Saat seçici kütüphanesi eklenmez. */
export const REMINDER_HOURS = [9, 13, 18, 21] as const;
export const DEFAULT_REMINDER_HOUR = 18;

/** Haftalık hatırlatma günü: Pazar (bildirim kütüphanesinde 1 = Pazar). */
export const WEEKLY_REMINDER_WEEKDAY = 1;

export const INBOX_REMINDER_TITLE = 'Gelen Kutusu';
export const INBOX_REMINDER_BODY = 'Yerleşmeyi bekleyen notların var. Bir göz atmak ister misin?';

/** Saklanan değerleri okur; bilinmeyen değer varsayılana döner (kapalı, 18:00). */
export function parseReminderSettings(
  frequency: string | null,
  hour: string | null,
): ReminderSettings {
  const parsedFrequency: ReminderFrequency =
    frequency === 'daily' || frequency === 'weekly' ? frequency : 'off';
  const parsedHour = hour !== null && /^\d{1,2}$/.test(hour) ? Number(hour) : -1;
  return {
    frequency: parsedFrequency,
    hour: parsedHour >= 0 && parsedHour <= 23 ? parsedHour : DEFAULT_REMINDER_HOUR,
  };
}

export type ReminderTrigger =
  | { type: 'daily'; hour: number; minute: 0 }
  | { type: 'weekly'; weekday: number; hour: number; minute: 0 };

/** Kurulacak tetikleyici; kapalıysa veya Gelen Kutusu boşsa `null` (bildirim yok). */
export function reminderTrigger(
  settings: ReminderSettings,
  inboxCount: number,
): ReminderTrigger | null {
  if (settings.frequency === 'off' || inboxCount <= 0) {
    return null;
  }
  return settings.frequency === 'daily'
    ? { type: 'daily', hour: settings.hour, minute: 0 }
    : { type: 'weekly', weekday: WEEKLY_REMINDER_WEEKDAY, hour: settings.hour, minute: 0 };
}

/** «Her gün 18:00», «Her pazar 09:00». */
export function reminderSummary(settings: ReminderSettings): string {
  const time = `${String(settings.hour).padStart(2, '0')}:00`;
  switch (settings.frequency) {
    case 'off':
      return 'Kapalı';
    case 'daily':
      return `Her gün ${time}`;
    case 'weekly':
      return `Her pazar ${time}`;
  }
}
