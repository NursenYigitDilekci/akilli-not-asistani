import { dueLabel, formatDateInput, parseDateInput } from '../dueDate';

describe('dueLabel (BL-05)', () => {
  const today = '2026-12-20'; // Pazar

  it('yakın günleri kelimeyle yazar', () => {
    expect(dueLabel('2026-12-20', today, true)).toEqual({ text: 'Bugün', overdue: false });
    expect(dueLabel('2026-12-21', today, true)).toEqual({ text: 'Yarın', overdue: false });
    expect(dueLabel('2026-12-25', today, true)).toEqual({ text: 'Cuma', overdue: false });
  });

  it('uzak tarihi gün ve ayla, başka yılı yılla yazar', () => {
    expect(dueLabel('2026-12-31', today, true).text).toBe('31 Ara');
    expect(dueLabel('2027-01-15', today, true).text).toBe('15 Oca 2027');
  });

  it('geçmiş tarih yalnız açık görevde gecikti sayılır', () => {
    expect(dueLabel('2026-12-19', today, true)).toEqual({ text: 'Dün', overdue: true });
    expect(dueLabel('2026-12-10', today, false)).toEqual({ text: '10 Ara', overdue: false });
  });
});

describe('parseDateInput / formatDateInput', () => {
  it('GG.AA.YYYY ve benzerlerini çözer', () => {
    expect(parseDateInput('25.12.2026')).toBe('2026-12-25');
    expect(parseDateInput(' 5/1/2027 ')).toBe('2027-01-05');
    expect(parseDateInput('25-12-2026')).toBe('2026-12-25');
  });

  it('geçersiz girişte null', () => {
    expect(parseDateInput('30.02.2026')).toBeNull();
    expect(parseDateInput('2026-12-25')).toBeNull();
    expect(parseDateInput('yarın')).toBeNull();
  });

  it('geri biçimler', () => {
    expect(formatDateInput('2026-01-05')).toBe('05.01.2026');
  });
});
