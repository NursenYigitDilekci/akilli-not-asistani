import {
  DEFAULT_REMINDER_HOUR,
  parseReminderSettings,
  reminderSummary,
  reminderTrigger,
  WEEKLY_REMINDER_WEEKDAY,
} from '../inboxReminder';

describe('Gelen Kutusu hatırlatması (BL-06)', () => {
  it('saklanan değerleri okur; bilinmeyen değerde kapalı ve 18:00', () => {
    expect(parseReminderSettings(null, null)).toEqual({ frequency: 'off', hour: DEFAULT_REMINDER_HOUR });
    expect(parseReminderSettings('daily', '9')).toEqual({ frequency: 'daily', hour: 9 });
    expect(parseReminderSettings('weekly', '0')).toEqual({ frequency: 'weekly', hour: 0 });
    expect(parseReminderSettings('aylik', '24')).toEqual({ frequency: 'off', hour: DEFAULT_REMINDER_HOUR });
    expect(parseReminderSettings('daily', '9.5').hour).toBe(DEFAULT_REMINDER_HOUR);
    expect(parseReminderSettings('daily', '').hour).toBe(DEFAULT_REMINDER_HOUR);
  });

  it('kapalıyken veya Gelen Kutusu boşken tetikleyici yok', () => {
    expect(reminderTrigger({ frequency: 'off', hour: 9 }, 5)).toBeNull();
    expect(reminderTrigger({ frequency: 'daily', hour: 9 }, 0)).toBeNull();
  });

  it('günlük ve haftalık (pazar) tetikleyici', () => {
    expect(reminderTrigger({ frequency: 'daily', hour: 9 }, 1)).toEqual({
      type: 'daily',
      hour: 9,
      minute: 0,
    });
    expect(reminderTrigger({ frequency: 'weekly', hour: 21 }, 3)).toEqual({
      type: 'weekly',
      weekday: WEEKLY_REMINDER_WEEKDAY,
      hour: 21,
      minute: 0,
    });
  });

  it('özet metni', () => {
    expect(reminderSummary({ frequency: 'off', hour: 9 })).toBe('Kapalı');
    expect(reminderSummary({ frequency: 'daily', hour: 9 })).toBe('Her gün 09:00');
    expect(reminderSummary({ frequency: 'weekly', hour: 18 })).toBe('Her pazar 18:00');
  });
});
