import { getCategory } from '../data/categoryRepository';
import type { SqlExecutor } from '../data/database';
import { INBOX_CATEGORY_ID } from '../data/schema';
import { getSetting } from '../data/settingsRepository';
import {
  INBOX_REMINDER_BODY,
  INBOX_REMINDER_FREQUENCY_KEY,
  INBOX_REMINDER_HOUR_KEY,
  INBOX_REMINDER_MINUTE_KEY,
  INBOX_REMINDER_TITLE,
  INBOX_REMINDER_WEEKDAY_KEY,
  parseReminderSettings,
  type ReminderTrigger,
  reminderTrigger,
} from '../domain/inboxReminder';

/** Bildirim kütüphanesinin bu iş için gereken kısmı; testlerde sahtesi verilir. */
export interface ReminderNotificationsApi {
  /** İzin verilmiş mi? (İzin burada istenmez; ayar ekranında, kullanıcı açarken istenir.) */
  isPermitted(): Promise<boolean>;
  cancel(id: string): Promise<void>;
  schedule(
    id: string,
    content: { title: string; body: string },
    trigger: ReminderTrigger,
  ): Promise<void>;
}

/** Tek hatırlatma: aynı kimlikle yeniden kurulur, çoğalmaz. */
export const INBOX_REMINDER_ID = 'inbox-reminder';

export type SyncResult = 'scheduled' | 'cleared' | 'no_permission';

/**
 * Ayarlara ve Gelen Kutusu'ndaki not sayısına göre hatırlatmayı kurar ya da kaldırır (BL-06).
 * Her çağrıda önce eski kayıt silinir; böylece kapatılan ayar veya boşalan kutu bildirim bırakmaz.
 */
export async function syncInboxReminder(
  db: SqlExecutor,
  api: ReminderNotificationsApi,
): Promise<SyncResult> {
  const settings = parseReminderSettings(
    await getSetting(db, INBOX_REMINDER_FREQUENCY_KEY),
    await getSetting(db, INBOX_REMINDER_HOUR_KEY),
    await getSetting(db, INBOX_REMINDER_MINUTE_KEY),
    await getSetting(db, INBOX_REMINDER_WEEKDAY_KEY),
  );
  const inbox = await getCategory(db, INBOX_CATEGORY_ID);
  const trigger = reminderTrigger(settings, inbox?.noteCount ?? 0);

  await api.cancel(INBOX_REMINDER_ID);
  if (trigger === null) {
    return 'cleared';
  }
  if (!(await api.isPermitted())) {
    return 'no_permission';
  }
  await api.schedule(
    INBOX_REMINDER_ID,
    { title: INBOX_REMINDER_TITLE, body: INBOX_REMINDER_BODY },
    trigger,
  );
  return 'scheduled';
}
