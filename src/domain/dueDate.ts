import { daysBetween } from './localDate';

const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

export type DueLabel = { text: string; overdue: boolean };

/**
 * Tarih etiketi (BL-05): «Bugün», «Yarın», «Dün», önümüzdeki 6 gün için gün adı, diğerleri
 * «25 Ara» (başka yılsa «25 Ara 2027»). Tamamlanmamış görevde geçmiş tarih «gecikti» sayılır.
 */
export function dueLabel(dueDate: string, today: string, isOpenTask: boolean): DueLabel {
  const diff = daysBetween(today, dueDate);
  const [y, m, d] = dueDate.split('-').map(Number);
  let text: string;
  if (diff === 0) {
    text = 'Bugün';
  } else if (diff === 1) {
    text = 'Yarın';
  } else if (diff === -1) {
    text = 'Dün';
  } else if (diff > 1 && diff < 7) {
    text = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  } else {
    const sameYear = y === Number(today.slice(0, 4));
    text = `${d} ${MONTHS[m - 1]}${sameYear ? '' : ` ${y}`}`;
  }
  return { text, overdue: isOpenTask && diff < 0 };
}

/** «2026-12-25» → «25.12.2026». */
export function formatDateInput(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  return `${d}.${m}.${y}`;
}
