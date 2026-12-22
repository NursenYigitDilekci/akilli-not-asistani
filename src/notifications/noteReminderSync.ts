import type { SqlExecutor } from '../data/database';
import { listReminders } from '../data/noteRepository';
import {
  NOTE_REMINDER_BODY,
  NOTE_REMINDER_PREFIX,
  NOTE_REMINDER_TITLE,
  planNoteReminders,
} from '../domain/noteReminder';
import type { TaskReminderApi } from './taskReminderSync';

let queue: Promise<unknown> = Promise.resolve();

/**
 * Görev başına hatırlatmaları (BL-21) kayıtlı duruma eşitler. Yalnız fark uygulanır: değişmeyen
 * bildirim silinip yeniden kurulmaz, böylece işlem yarıda kesilirse kurulu hatırlatma kaybolmaz.
 * Çağrılar sıraya girer; eski bir plan yenisinin üstüne yazamaz. `rebuild` kurulu olanları da yeniden
 * kurar (Android'de kesin alarm izni yeni verildiyse).
 */
export function syncNoteReminders(
  db: SqlExecutor,
  api: TaskReminderApi,
  now: () => Date = () => new Date(),
  rebuild = false,
): Promise<void> {
  const run = queue.then(() => apply(db, api, now(), rebuild));
  queue = run.catch(() => undefined);
  return run;
}

async function apply(
  db: SqlExecutor,
  api: TaskReminderApi,
  now: Date,
  rebuild: boolean,
): Promise<void> {
  const plans = planNoteReminders(await listReminders(db), now);
  const wanted = new Set(plans.map((plan) => plan.id));
  const existing = new Set(
    (await api.listScheduledIds()).filter((id) => id.startsWith(NOTE_REMINDER_PREFIX)),
  );
  for (const id of existing) {
    if (!wanted.has(id)) {
      await api.cancel(id);
    }
  }
  // Aynı kimlikle yeniden kurmak eskisinin yerine geçer; önce silmek gerekmez.
  const missing = plans.filter((plan) => rebuild || !existing.has(plan.id));
  if (missing.length === 0 || !(await api.isPermitted())) {
    return;
  }
  for (const plan of missing) {
    await api.scheduleAt(
      plan.id,
      { title: NOTE_REMINDER_TITLE, body: NOTE_REMINDER_BODY },
      plan.at,
    );
  }
}
