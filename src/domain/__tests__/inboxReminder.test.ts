import {
  DEFAULT_REMINDER_HOUR,
  DEFAULT_REMINDER_WEEKDAY,
  parseReminderSettings,
  reminderSummary,
  reminderTrigger,
} from '../inboxReminder';

const at = (hour: number, minute = 0, weekday = DEFAULT_REMINDER_WEEKDAY) => ({
  hour,
  minute,
  weekday,
});

describe('Gelen Kutusu hatırlatması (BL-06, BL-21)', () => {
  it('saklanan değerleri okur; bilinmeyen değerde kapalı, pazar ve 18:00', () => {
    const defaults = at(DEFAULT_REMINDER_HOUR);
    expect(parseReminderSettings(null, null)).toEqual({ frequency: 'off', ...defaults });
    expect(parseReminderSettings('weekly', '0', '45', '4')).toEqual({
      frequency: 'weekly',
      ...at(0, 45, 4),
    });
    expect(parseReminderSettings('aylik', '24', '60', '8')).toEqual({
      frequency: 'off',
      ...defaults,
    });
    expect(parseReminderSettings('daily', '9.5').hour).toBe(DEFAULT_REMINDER_HOUR);
    expect(parseReminderSettings('daily', '').hour).toBe(DEFAULT_REMINDER_HOUR);
  });

  it('eski sürümün kaydı (dakikasız, günsüz) aynı anlama gelir', () => {
    expect(parseReminderSettings('weekly', '9')).toEqual({ frequency: 'weekly', ...at(9) });
  });

  it('kapalıyken veya Gelen Kutusu boşken tetikleyici yok', () => {
    expect(reminderTrigger({ frequency: 'off', ...at(9) }, 5)).toBeNull();
    expect(reminderTrigger({ frequency: 'daily', ...at(9) }, 0)).toBeNull();
  });

  it('günlük ve seçilen günde haftalık tetikleyici', () => {
    expect(reminderTrigger({ frequency: 'daily', ...at(9, 20) }, 1)).toEqual({
      type: 'daily',
      hour: 9,
      minute: 20,
    });
    expect(reminderTrigger({ frequency: 'weekly', ...at(21, 5, 6) }, 3)).toEqual({
      type: 'weekly',
      weekday: 6,
      hour: 21,
      minute: 5,
    });
  });

  it('özet metni', () => {
    expect(reminderSummary({ frequency: 'off', ...at(9) })).toBe('Kapalı');
    expect(reminderSummary({ frequency: 'daily', ...at(9, 5) })).toBe('Her gün 09:05');
    expect(reminderSummary({ frequency: 'weekly', ...at(18, 0, 6) })).toBe('Her cuma 18:00');
  });
});
