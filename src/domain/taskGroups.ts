import { daysBetween } from './localDate';
import type { Note } from './note';

export type TaskGroupKey = 'overdue' | 'today' | 'upcoming' | 'undated';

export type TaskGroup = { key: TaskGroupKey; title: string; tasks: Note[] };

const TITLES: Record<TaskGroupKey, string> = {
  overdue: 'Gecikti',
  today: 'Bugün',
  upcoming: 'Yakında',
  undated: 'Tarihsiz',
};

const ORDER: readonly TaskGroupKey[] = ['overdue', 'today', 'upcoming', 'undated'];

function groupOf(task: Note, today: string): TaskGroupKey {
  if (task.dueDate === null) {
    return 'undated';
  }
  const diff = daysBetween(today, task.dueDate);
  if (diff < 0) {
    return 'overdue';
  }
  return diff === 0 ? 'today' : 'upcoming';
}

/**
 * Açık görevleri Yapılacaklar sekmesindeki gruplara ayırır (ADR-026): Gecikti / Bugün / Yakında /
 * Tarihsiz. Boş gruplar dönmez; her grupta gelen sıra korunur (`listOpenTasks` sırası).
 */
export function groupOpenTasks(tasks: readonly Note[], today: string): TaskGroup[] {
  const buckets: Record<TaskGroupKey, Note[]> = { overdue: [], today: [], upcoming: [], undated: [] };
  for (const task of tasks) {
    buckets[groupOf(task, today)].push(task);
  }
  return ORDER.filter((key) => buckets[key].length > 0).map((key) => ({
    key,
    title: TITLES[key],
    tasks: buckets[key],
  }));
}

/** Bugün ve geciken açık görev sayısı (sekme rozeti ve Yaz ekranındaki özet). */
export function countDueNow(tasks: readonly Note[], today: string): number {
  return tasks.filter((task) => {
    const key = groupOf(task, today);
    return key === 'overdue' || key === 'today';
  }).length;
}
