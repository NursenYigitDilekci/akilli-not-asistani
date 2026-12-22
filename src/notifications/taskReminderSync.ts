import type { SqlExecutor } from '../data/database';
import { getSetting } from '../data/settingsRepository';
import {
  parseTaskReminderSettings,
  planTaskReminders,
  TASK_REMINDER_ENABLED_KEY,
  TASK_REMINDER_HOUR_KEY,
  TASK_REMINDER_MINUTE_KEY,
  TASK_REMINDER_PREFIX,
} from '../domain/taskReminder';

/** Bildirim kütüphanesinin bu iş için gereken kısmı; testlerde sahtesi verilir. */
export interface TaskReminderApi {
  isPermitted(): Promise<boolean>;
  /** Kurulu yerel bildirimlerin kimlikleri. */
  listScheduledIds(): Promise<string[]>;
  cancel(id: string): Promise<void>;
  scheduleAt(id: string, content: { title: string; body: string }, at: Date): Promise<void>;
}

/**
 * Görev hatırlatmalarını yeniden kurar: önce bu özelliğin eski bildirimleri silinir, sonra plan
 * kurulur. Açılışta, arka plana geçerken ve ayar değişince çağrılır (Gelen Kutusu hatırlatması ile
 * aynı yaklaşım).
 */
export async function syncTaskReminders(
  db: SqlExecutor,
  api: TaskReminderApi,
  now: Date = new Date(),
): Promise<'scheduled' | 'cleared' | 'no_permission'> {
  const settings = parseTaskReminderSettings(
    await getSetting(db, TASK_REMINDER_ENABLED_KEY),
    await getSetting(db, TASK_REMINDER_HOUR_KEY),
    await getSetting(db, TASK_REMINDER_MINUTE_KEY),
  );
  const rows = await db.getAll<{ due_date: string }>(
    `SELECT due_date FROM notes
     WHERE kind = 'task' AND completed_at IS NULL AND due_date IS NOT NULL`,
  );
  const plans = planTaskReminders(
    rows.map((row) => row.due_date),
    settings,
    now,
  );

  for (const id of await api.listScheduledIds()) {
    if (id.startsWith(TASK_REMINDER_PREFIX)) {
      await api.cancel(id);
    }
  }
  if (plans.length === 0) {
    return 'cleared';
  }
  if (!(await api.isPermitted())) {
    return 'no_permission';
  }
  for (const plan of plans) {
    await api.scheduleAt(plan.id, { title: plan.title, body: plan.body }, plan.at);
  }
  return 'scheduled';
}
