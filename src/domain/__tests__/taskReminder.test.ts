import { parseTaskReminderSettings, planTaskReminders } from '../taskReminder';

// Yerel saat: 21.12.2026 10:30
const NOW = new Date(2026, 11, 21, 10, 30);
const on = { enabled: true, hour: 9, minute: 0 };

describe('görev tarihi hatırlatması', () => {
  it('ayarları okur; bilinmeyen kapalı/09:00', () => {
    expect(parseTaskReminderSettings(null, null)).toEqual({ enabled: false, hour: 9, minute: 0 });
    expect(parseTaskReminderSettings('1', '18')).toEqual({ enabled: true, hour: 18, minute: 0 });
    expect(parseTaskReminderSettings('1', '99')).toEqual({ enabled: true, hour: 9, minute: 0 });
  });

  it('kapalıysa hiçbir şey kurulmaz', () => {
    expect(planTaskReminders(['2026-12-22'], { ...on, enabled: false }, NOW)).toEqual([]);
  });

  it('günlük özet; saati geçen bugün atlanır, bugünkü görev ertesi gün gecikmiş sayılır', () => {
    const plans = planTaskReminders(
      ['2026-12-21', '2026-12-22', '2026-12-22', '2026-12-25'],
      on,
      NOW,
    );
    expect(plans.map((p) => [p.id, p.body])).toEqual([
      ['task-reminder-2026-12-22', 'Bugün 2 görevin var. 1 görevin tarihi geçti.'],
      ['task-reminder-2026-12-25', 'Bugün 1 görevin var.'],
    ]);
    expect(plans[0].at).toEqual(new Date(2026, 11, 22, 9, 0));
  });

  it('saat henüz gelmediyse bugün de kurulur; gecikmişler yalnız ilk bildirimde', () => {
    const plans = planTaskReminders(['2026-12-01', '2026-12-23'], { ...on, hour: 18 }, NOW);
    expect(plans.map((p) => [p.id, p.body])).toEqual([
      ['task-reminder-2026-12-21', '1 görevin tarihi geçti.'],
      ['task-reminder-2026-12-23', 'Bugün 1 görevin var.'],
    ]);
  });

  it('dakika da geçerlidir: 10:45 henüz gelmedi, bugün kurulur (BL-21)', () => {
    const settings = parseTaskReminderSettings('1', '10', '45');
    const [plan] = planTaskReminders(['2026-12-21'], settings, NOW);
    expect(plan.at).toEqual(new Date(2026, 11, 21, 10, 45));
  });

  it('pencere dışındaki tarihler kurulmaz', () => {
    expect(planTaskReminders(['2027-03-01'], on, NOW)).toEqual([]);
  });
});
