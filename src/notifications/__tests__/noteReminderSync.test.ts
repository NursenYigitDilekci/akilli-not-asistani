/// <reference types="node" />
/**
 * @jest-environment node
 */
import type { AppDatabase } from '../../data/database';
import {
  deleteNote,
  getNote,
  setNoteKind,
  setNoteReminder,
  setTaskCompleted,
} from '../../data/noteRepository';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { noteIdFromReminder } from '../../domain/noteReminder';
import { syncNoteReminders } from '../noteReminderSync';
import type { TaskReminderApi } from '../taskReminderSync';

const NOW = new Date(2026, 11, 21, 10, 30);
const T0 = NOW.toISOString();

function fakeApi(permitted = true) {
  const scheduled = new Map<string, { body: string; at: Date }>();
  const log: string[] = [];
  const api: TaskReminderApi = {
    isPermitted: async () => permitted,
    listScheduledIds: async () => [...scheduled.keys()],
    cancel: async (id) => {
      log.push('cancel');
      scheduled.delete(id);
    },
    scheduleAt: async (id, content, at) => {
      log.push('schedule');
      scheduled.set(id, { body: content.body, at });
    },
  };
  const noteIds = () => [...scheduled.keys()].map(noteIdFromReminder);
  return { api, scheduled, log, noteIds };
}

describe('görev hatırlatması: kayıt ve bildirim (BL-21)', () => {
  let db: AppDatabase;
  const sync = (api: TaskReminderApi) => syncNoteReminders(db, api, () => NOW);

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db);
    // Sentetik görevler; bildirim içeriğine girmediği test ediliyor.
    for (const id of ['t1', 't2']) {
      await db.run(
        `INSERT INTO notes (id, text, category_id, created_at, updated_at, kind)
         VALUES (?, 'Gizli görev metni', ?, ?, ?, 'task')`,
        [id, INBOX_CATEGORY_ID, T0, T0],
      );
    }
  });

  afterEach(async () => {
    await db.close();
  });

  it('geçmiş ve bozuk zaman ile not türü reddedilir', async () => {
    expect(await setNoteReminder(db, 't1', '2026-12-21T10:30', NOW)).toEqual({
      ok: false,
      error: 'past_reminder',
    });
    expect(await setNoteReminder(db, 't1', '2026-12-22 09:00', NOW)).toEqual({
      ok: false,
      error: 'invalid_date',
    });
    await setNoteKind(db, 't1', 'note', T0);
    expect(await setNoteReminder(db, 't1', '2026-12-22T09:00', NOW)).toEqual({
      ok: false,
      error: 'not_task',
    });
    expect(await setNoteReminder(db, 'yok', null, NOW)).toEqual({ ok: false, error: 'not_found' });
  });

  it('seçilen anda kurar; metin içermez; değişmeyeni yeniden kurmaz', async () => {
    await setNoteReminder(db, 't1', '2026-12-22T14:35', NOW);
    const { api, scheduled, log } = fakeApi();
    await sync(api);
    await sync(api);
    expect(log).toEqual(['schedule']);
    await syncNoteReminders(db, api, () => NOW, true); // Kesin alarm izni sonradan verildi.
    expect(log).toEqual(['schedule', 'schedule']);
    const [reminder] = [...scheduled.values()];
    expect(reminder.at).toEqual(new Date(2026, 11, 22, 14, 35));
    expect(reminder.body).not.toContain('Gizli');
  });

  it('zaman değişince taşınır; tamamlanınca, silinince ve nota çevrilince kalkar', async () => {
    const { api, scheduled, noteIds } = fakeApi();
    scheduled.set('inbox-reminder', { body: '', at: NOW });
    await setNoteReminder(db, 't1', '2026-12-22T09:00', NOW);
    await setNoteReminder(db, 't2', '2026-12-22T10:00', NOW);
    await sync(api);
    await setNoteReminder(db, 't1', '2026-12-23T09:00', NOW);
    await setTaskCompleted(db, 't2', true, T0);
    await sync(api);
    expect(noteIds()).toEqual([null, 't1']);
    expect([...scheduled.values()][1].at).toEqual(new Date(2026, 11, 23, 9, 0));

    // «Geri al»: görev açılınca hatırlatma da döner.
    await setTaskCompleted(db, 't2', false, T0);
    await sync(api);
    expect(noteIds()).toEqual([null, 't1', 't2']);

    await setNoteKind(db, 't1', 'note', T0);
    await deleteNote(db, 't2');
    await sync(api);
    expect([...scheduled.keys()]).toEqual(['inbox-reminder']);
    expect((await getNote(db, 't1'))?.remindAt).toBeNull();
  });

  it('izin yoksa kurmaz ama artık istenmeyeni siler', async () => {
    await setNoteReminder(db, 't1', '2026-12-22T09:00', NOW);
    const { api, scheduled } = fakeApi(false);
    scheduled.set('note-reminder-1-eski', { body: '', at: NOW });
    await sync(api);
    expect(scheduled.size).toBe(0);
  });

  it('art arda çağrılarda son durum kalır', async () => {
    const { api, noteIds } = fakeApi();
    await setNoteReminder(db, 't1', '2026-12-22T09:00', NOW);
    const first = sync(api);
    await setNoteReminder(db, 't1', null, NOW);
    await Promise.all([first, sync(api)]);
    expect(noteIds()).toEqual([]);
  });
});
