import { addDays, daysBetween, isDateKey, localDateKey } from '../localDate';
import { ageLabel, resurfaceIndex } from '../resurface';

describe('localDate', () => {
  it('yerel tarihi YYYY-MM-DD verir', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('geçerli takvim gününü tanır', () => {
    expect(isDateKey('2026-02-28')).toBe(true);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('25.12.2026')).toBe(false);
  });

  it('gün ekler ve farkı hesaplar (ay/yıl geçişi dahil)', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(daysBetween('2026-12-25', '2026-12-20')).toBe(-5);
  });
});

describe('resurface (BL-18)', () => {
  it('aynı gün aynı adayı, aday yoksa null verir', () => {
    expect(resurfaceIndex('2026-12-20', 10)).toBe(resurfaceIndex('2026-12-20', 10));
    expect(resurfaceIndex('2026-12-20', 0)).toBeNull();
  });

  it('günler arasında farklı adaylara dağılır', () => {
    const picks = new Set(
      Array.from({ length: 30 }, (_, i) => resurfaceIndex(addDays('2026-12-01', i), 10)),
    );
    expect(picks.size).toBeGreaterThan(3);
  });

  it('yaşı okunur biçimde yazar', () => {
    expect(ageLabel(12)).toBe('12 gün önce');
    expect(ageLabel(95)).toBe('3 ay önce');
    expect(ageLabel(400)).toBe('1 yıl önce');
  });
});
