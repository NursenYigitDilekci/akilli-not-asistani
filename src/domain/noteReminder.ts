/**
 * Tek görev için gün ve saatli hatırlatma (BL-21, ADR-028). Zaman, cihazın yerel saatiyle
 * `YYYY-MM-DDTHH:MM` olarak saklanır: saat dilimi değişse de «09:00» yine 09:00'dur. Bildirim yereldir
 * ve görev metni içermez; kilit ekranında görünebilir.
 */
import { formatTime } from './clockTime';
import { dueLabel } from './dueDate';
import { addDays, isDateKey, localDateKey } from './localDate';

export const NOTE_REMINDER_PREFIX = 'note-reminder-';
export const NOTE_REMINDER_TITLE = 'Görev hatırlatması';
export const NOTE_REMINDER_BODY = 'Hatırlatmamı istediğin bir görev var. Görmek için dokun.';

/** iOS en fazla 64 bekleyen bildirim tutar; en yakın olanlar kurulur, kalanı sonraki açılışta. */
export const NOTE_REMINDER_LIMIT = 40;

const PRESET_MORNING_HOUR = 9;
const PRESET_EVENING_HOUR = 18;

export function isReminderAt(value: string): boolean {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
  return (
    match !== null && isDateKey(match[1]) && Number(match[2]) <= 23 && Number(match[3]) <= 59
  );
}

/** Yerel tarih-saat → saklanan biçim (saniye atılır). */
export function toReminderAt(date: Date): string {
  return `${localDateKey(date)}T${formatTime(date.getHours(), date.getMinutes())}`;
}

/** Saklanan biçim → cihazın yerel saatinde an. */
export function reminderDate(remindAt: string): Date {
  const [day, time] = remindAt.split('T');
  const [y, m, d] = day.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hour, minute);
}

/** «Yarın 14:30», «25 Ara 09:00». */
export function reminderLabel(remindAt: string, today: string): string {
  const [day, time] = remindAt.split('T');
  return `${dueLabel(day, today, false).text} ${time}`;
}

export type ReminderPreset = { label: string; remindAt: string };

/** Hazır seçenekler; geçmiş zaman önerilmez. */
export function reminderPresets(now: Date, dueDate: string | null): ReminderPreset[] {
  const today = localDateKey(now);
  const tomorrow = addDays(today, 1);
  const morning = formatTime(PRESET_MORNING_HOUR, 0);
  const evening = formatTime(PRESET_EVENING_HOUR, 0);
  const presets: ReminderPreset[] = [
    { label: '1 saat sonra', remindAt: toReminderAt(new Date(now.getTime() + 3_600_000)) },
  ];
  if (now.getHours() < PRESET_EVENING_HOUR) {
    presets.push({ label: `Bugün ${evening}`, remindAt: `${today}T${evening}` });
  }
  presets.push({ label: `Yarın ${morning}`, remindAt: `${tomorrow}T${morning}` });
  if (dueDate !== null && dueDate > tomorrow) {
    presets.push({ label: `Görev günü ${morning}`, remindAt: `${dueDate}T${morning}` });
  }
  return presets;
}

export type PlannedNoteReminder = { id: string; at: Date };

/**
 * Kurulacak bildirimler: gelecekteki hatırlatmalar, en yakın önce. Kimlik zamanı da taşır; zaman (ya
 * da saat dilimi) değişince kimlik değişir ve eski bildirim kaldırılıp yenisi kurulur.
 */
export function planNoteReminders(
  tasks: readonly { id: string; remindAt: string }[],
  now: Date,
  limit = NOTE_REMINDER_LIMIT,
): PlannedNoteReminder[] {
  return tasks
    .filter((task) => isReminderAt(task.remindAt))
    .map((task) => ({ noteId: task.id, at: reminderDate(task.remindAt) }))
    .filter(({ at }) => at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, limit)
    .map(({ noteId, at }) => ({ id: `${NOTE_REMINDER_PREFIX}${at.getTime()}-${noteId}`, at }));
}

/** Bildirim kimliğinden notun kimliği; bu türden bir bildirim değilse `null`. */
export function noteIdFromReminder(identifier: string): string | null {
  const match = /^note-reminder-\d+-(.+)$/.exec(identifier);
  return match === null ? null : match[1];
}
