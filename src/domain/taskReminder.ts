import { parseStoredInt } from './clockTime';

/**
 * Görev tarihi hatırlatması (ADR-018'de ertelenen, ADR-024). Açıksa, tarihi olan açık görevler için
 * her gün seçilen saatte tek bir özet bildirim kurulur: «Bugün 2 görevin var». Bu özet görev
 * başına bildirim üretmez; tek görev için saatli hatırlatma `noteReminder.ts`'tedir (BL-21). Bildirim not metni
 * içermez; kilit ekranında görünebilir. Yalnız yerel bildirim; sunucu yok.
 */

export const TASK_REMINDER_ENABLED_KEY = 'task_reminder_enabled';
export const TASK_REMINDER_HOUR_KEY = 'task_reminder_hour';
export const TASK_REMINDER_MINUTE_KEY = 'task_reminder_minute';
export const DEFAULT_TASK_REMINDER_HOUR = 9;
/** Kaç gün ilerisi için bildirim kurulur (uygulama her açılışta yeniden hesaplar). */
export const TASK_REMINDER_DAYS = 14;
export const TASK_REMINDER_PREFIX = 'task-reminder-';
export const TASK_REMINDER_TITLE = 'Yapılacaklar';

export type TaskReminderSettings = { enabled: boolean; hour: number; minute: number };

export function parseTaskReminderSettings(
  enabled: string | null,
  hour: string | null,
  minute: string | null = null,
): TaskReminderSettings {
  return {
    enabled: enabled === '1',
    hour: parseStoredInt(hour, 0, 23, DEFAULT_TASK_REMINDER_HOUR),
    minute: parseStoredInt(minute, 0, 59, 0),
  };
}

export type PlannedReminder = { id: string; at: Date; title: string; body: string };

function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function body(dueToday: number, overdue: number): string {
  const parts: string[] = [];
  if (dueToday > 0) {
    parts.push(`Bugün ${dueToday} görevin var.`);
  }
  if (overdue > 0) {
    parts.push(`${overdue} görevin tarihi geçti.`);
  }
  return parts.join(' ');
}

/**
 * Kurulacak bildirimler. `dueDates`: açık görevlerin `YYYY-MM-DD` tarihleri (yerel gün).
 * Geçmiş saatler atlanır; bugünün bildirimi gecikmiş görevleri de sayar.
 */
export function planTaskReminders(
  dueDates: readonly string[],
  settings: TaskReminderSettings,
  now: Date,
  days = TASK_REMINDER_DAYS,
): PlannedReminder[] {
  if (!settings.enabled) {
    return [];
  }
  const counts = new Map<string, number>();
  for (const date of dueDates) {
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  const plans: PlannedReminder[] = [];
  for (let offset = 0; offset < days; offset++) {
    const at = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      settings.hour,
      settings.minute,
      0,
      0,
    );
    if (at.getTime() <= now.getTime()) {
      continue;
    }
    const key = dayKey(at);
    const dueToday = counts.get(key) ?? 0;
    // Gecikmiş: o günden önceki tarihler. Yalnız ilk bildirimde sayılır; sonraki günlerde aynı
    // görevler tekrar tekrar hatırlatılmaz (uygulama açılınca plan zaten yeniden hesaplanır).
    const overdue = plans.length === 0 ? dueDates.filter((date) => date < key).length : 0;
    if (dueToday === 0 && overdue === 0) {
      continue;
    }
    plans.push({
      id: `${TASK_REMINDER_PREFIX}${key}`,
      at,
      title: TASK_REMINDER_TITLE,
      body: body(dueToday, overdue),
    });
  }
  return plans;
}
