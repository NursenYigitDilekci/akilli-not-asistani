import {
  isReminderAt,
  noteIdFromReminder,
  planNoteReminders,
  reminderDate,
  reminderLabel,
  reminderPresets,
  toReminderAt,
} from '../noteReminder';

// Yerel saat: 21.12.2026 (pazartesi) 10:30
const NOW = new Date(2026, 11, 21, 10, 30);

describe('görev başına hatırlatma (BL-21)', () => {
  it('biçimi doğrular ve iki yönde çevirir', () => {
    expect(isReminderAt('2026-12-22T09:05')).toBe(true);
    for (const bad of ['2026-02-30T09:00', '2026-12-22T24:00', '2026-12-22T09:60', '2026-12-22', '']) {
      expect(isReminderAt(bad)).toBe(false);
    }
    expect(reminderDate('2026-12-22T09:05')).toEqual(new Date(2026, 11, 22, 9, 5));
    expect(toReminderAt(new Date(2026, 11, 22, 9, 5, 59))).toBe('2026-12-22T09:05');
  });

  it('etiket: gün ve saat', () => {
    expect(reminderLabel('2026-12-22T14:30', '2026-12-21')).toBe('Yarın 14:30');
    expect(reminderLabel('2026-12-31T09:00', '2026-12-21')).toBe('31 Ara 09:00');
  });

  it('hazır seçenekler geçmişte kalmaz; uzak görev günü eklenir', () => {
    expect(reminderPresets(NOW, '2026-12-25')).toEqual([
      { label: '1 saat sonra', remindAt: '2026-12-21T11:30' },
      { label: 'Bugün 18:00', remindAt: '2026-12-21T18:00' },
      { label: 'Yarın 09:00', remindAt: '2026-12-22T09:00' },
      { label: 'Görev günü 09:00', remindAt: '2026-12-25T09:00' },
    ]);
    const late = reminderPresets(new Date(2026, 11, 21, 23, 30), '2026-12-22');
    expect(late.map((preset) => preset.remindAt)).toEqual(['2026-12-22T00:30', '2026-12-22T09:00']);
  });

  it('plan: yalnız gelecek, en yakın önce, sınırlı; kimlik zamanla değişir', () => {
    const plans = planNoteReminders(
      [
        { id: 'c', remindAt: '2026-12-24T09:00' },
        { id: 'gecmis', remindAt: '2026-12-21T10:30' },
        { id: 'a', remindAt: '2026-12-21T10:31' },
        { id: 'b', remindAt: '2026-12-23T09:00' },
        { id: 'bozuk', remindAt: 'yarın' },
      ],
      NOW,
      2,
    );
    expect(plans.map((plan) => noteIdFromReminder(plan.id))).toEqual(['a', 'b']);
    const [moved] = planNoteReminders([{ id: 'b', remindAt: '2026-12-23T10:00' }], NOW);
    expect(moved.id).not.toBe(plans[1].id);
  });

  it('kimlikten notu bulur; başka bildirimlerde null', () => {
    expect(noteIdFromReminder('note-reminder-1800000000000-ab-12-cd')).toBe('ab-12-cd');
    expect(noteIdFromReminder('task-reminder-2026-12-22')).toBeNull();
    expect(noteIdFromReminder('inbox-reminder')).toBeNull();
  });
});
