/// <reference types="node" />
/**
 * @jest-environment node
 */
import type { AppDatabase } from '../../data/database';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { setSetting } from '../../data/settingsRepository';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { TASK_REMINDER_ENABLED_KEY, TASK_REMINDER_HOUR_KEY } from '../../domain/taskReminder';
import { syncTaskReminders, type TaskReminderApi } from '../taskReminderSync';

const NOW = new Date(2026, 11, 21, 10, 30);

function fakeApi(permitted = true, existing: string[] = []) {
  const scheduled = new Map<string, { body: string; at: Date }>(
    existing.map((id) => [id, { body: '', at: NOW }]),
  );
  const api: TaskReminderApi = {
    isPermitted: async () => permitted,
    listScheduledIds: async () => [...scheduled.keys()],
    cancel: async (id) => {
      scheduled.delete(id);
    },
    scheduleAt: async (id, content, at) => {
      scheduled.set(id, { body: content.body, at });
    },
  };
  return { api, scheduled };
}

async function addTask(db: AppDatabase, id: string, dueDate: string | null, completed = false) {
  // Sentetik görev; gerçek kullanıcı notu değildir.
  await db.run(
    `INSERT INTO notes (id, text, category_id, created_at, updated_at, kind, due_date, completed_at)
     VALUES (?, 'Örnek görev', ?, ?, ?, 'task', ?, ?)`,
    [
      id,
      INBOX_CATEGORY_ID,
      NOW.toISOString(),
      NOW.toISOString(),
      dueDate,
      completed ? NOW.toISOString() : null,
    ],
  );
}

describe('syncTaskReminders', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db);
  });

  afterEach(async () => {
    await db.close();
  });

  it('kapalıyken eski görev bildirimlerini siler, başka bildirimlere dokunmaz', async () => {
    const { api, scheduled } = fakeApi(true, ['task-reminder-2026-12-22', 'inbox-reminder']);
    await addTask(db, 't1', '2026-12-22');
    expect(await syncTaskReminders(db, api, NOW)).toBe('cleared');
    expect([...scheduled.keys()]).toEqual(['inbox-reminder']);
  });

  it('açıkken tarihli açık görevler için kurar; tamamlanan ve tarihsiz sayılmaz', async () => {
    await setSetting(db, TASK_REMINDER_ENABLED_KEY, '1');
    await setSetting(db, TASK_REMINDER_HOUR_KEY, '9');
    await addTask(db, 't1', '2026-12-22');
    await addTask(db, 't2', '2026-12-22', true);
    await addTask(db, 't3', null);
    const { api, scheduled } = fakeApi();
    expect(await syncTaskReminders(db, api, NOW)).toBe('scheduled');
    expect([...scheduled.entries()].map(([id, v]) => [id, v.body])).toEqual([
      ['task-reminder-2026-12-22', 'Bugün 1 görevin var.'],
    ]);
  });

  it('izin yoksa kurmaz', async () => {
    await setSetting(db, TASK_REMINDER_ENABLED_KEY, '1');
    await addTask(db, 't1', '2026-12-22');
    const { api, scheduled } = fakeApi(false);
    expect(await syncTaskReminders(db, api, NOW)).toBe('no_permission');
    expect(scheduled.size).toBe(0);
  });
});
