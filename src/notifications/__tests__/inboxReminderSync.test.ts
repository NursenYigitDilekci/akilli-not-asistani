/// <reference types="node" />
/**
 * @jest-environment node
 */
import type { AppDatabase } from '../../data/database';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { setSetting } from '../../data/settingsRepository';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import {
  INBOX_REMINDER_BODY,
  INBOX_REMINDER_FREQUENCY_KEY,
  INBOX_REMINDER_HOUR_KEY,
  type ReminderTrigger,
} from '../../domain/inboxReminder';
import {
  INBOX_REMINDER_ID,
  type ReminderNotificationsApi,
  syncInboxReminder,
} from '../inboxReminderSync';

const T0 = '2026-12-20T10:00:00.000Z';

function fakeApi(permitted = true) {
  const log: string[] = [];
  const scheduled: { id: string; body: string; trigger: ReminderTrigger }[] = [];
  const api: ReminderNotificationsApi = {
    isPermitted: async () => permitted,
    cancel: async (id) => {
      log.push(`cancel:${id}`);
    },
    schedule: async (id, content, trigger) => {
      log.push(`schedule:${id}`);
      scheduled.push({ id, body: content.body, trigger });
    },
  };
  return { api, log, scheduled };
}

describe('syncInboxReminder (BL-06)', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db, () => T0);
  });

  afterEach(async () => {
    await db.close();
  });

  async function addInboxNote(id: string) {
    // Sentetik not; bildirim içeriğine girmediği test ediliyor.
    await db.run(
      'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [id, 'Gizli not metni', INBOX_CATEGORY_ID, T0, T0],
    );
  }

  it('varsayılan kapalı: yalnız eski kayıt silinir', async () => {
    await addInboxNote('n1');
    const { api, log } = fakeApi();
    expect(await syncInboxReminder(db, api)).toBe('cleared');
    expect(log).toEqual([`cancel:${INBOX_REMINDER_ID}`]);
  });

  it('açık ve kutu doluysa tek kimlikle kurar; bildirimde not metni yok', async () => {
    await setSetting(db, INBOX_REMINDER_FREQUENCY_KEY, 'daily');
    await setSetting(db, INBOX_REMINDER_HOUR_KEY, '9');
    await addInboxNote('n1');
    const { api, log, scheduled } = fakeApi();
    expect(await syncInboxReminder(db, api)).toBe('scheduled');
    expect(await syncInboxReminder(db, api)).toBe('scheduled');
    expect(log).toEqual([
      `cancel:${INBOX_REMINDER_ID}`,
      `schedule:${INBOX_REMINDER_ID}`,
      `cancel:${INBOX_REMINDER_ID}`,
      `schedule:${INBOX_REMINDER_ID}`,
    ]);
    expect(scheduled[0]).toEqual({
      id: INBOX_REMINDER_ID,
      body: INBOX_REMINDER_BODY,
      trigger: { type: 'daily', hour: 9, minute: 0 },
    });
    expect(JSON.stringify(scheduled)).not.toContain('Gizli');
  });

  it('kutu boşalınca kayıt silinir; izin yoksa kurulmaz', async () => {
    await setSetting(db, INBOX_REMINDER_FREQUENCY_KEY, 'weekly');
    const empty = fakeApi();
    expect(await syncInboxReminder(db, empty.api)).toBe('cleared');
    expect(empty.scheduled).toEqual([]);

    await addInboxNote('n1');
    const denied = fakeApi(false);
    expect(await syncInboxReminder(db, denied.api)).toBe('no_permission');
    expect(denied.log).toEqual([`cancel:${INBOX_REMINDER_ID}`]);
  });
});
