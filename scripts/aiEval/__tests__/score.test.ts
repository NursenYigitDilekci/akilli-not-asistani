import { EVAL_CASES } from '../cases';
import { scoreCase, summarize } from '../score';

describe('AI doğruluk seti puanlaması (BL-16)', () => {
  const testCase = {
    id: 'x',
    input: 'Süt al, yarın İstanbul toplantısı',
    expected: [
      { match: 'süt', category: 'm', kind: 'task' as const, dueDate: null },
      { match: 'istanbul', category: 'i', dueDate: '2026-12-22' },
    ],
  };

  it('kusursuz yanıtta tüm kontroller geçer', () => {
    const score = scoreCase(testCase, [
      { text: 'Süt al', categoryId: 'm', kind: 'task', dueDate: null },
      { text: 'Yarın İstanbul toplantısı', categoryId: 'i', kind: 'note', dueDate: '2026-12-22' },
    ]);
    expect(score).toEqual({ id: 'x', countOk: true, checks: 8, passed: 8, problems: [] });
  });

  it('yanlış kategori, eksik tür ve eksik not ayrı sayılır', () => {
    const score = scoreCase(testCase, [{ text: 'Süt al', categoryId: null }]);
    expect(score.countOk).toBe(false);
    expect(score.checks).toBe(8);
    expect(score.passed).toBe(2);
    expect(score.problems).toEqual([
      'not sayısı 1, beklenen 2',
      '«süt» kategori: null, beklenen m',
      '«süt» tür: note, beklenen task',
      '«istanbul» bulunamadı',
    ]);
  });

  it('özet toplar; örnek setinde her girişin beklentisi var', () => {
    const perfect = scoreCase(testCase, [
      { text: 'Süt al', categoryId: 'm', kind: 'task', dueDate: null },
      { text: 'İstanbul', categoryId: 'i', dueDate: '2026-12-22' },
    ]);
    expect(summarize([perfect])).toEqual({ cases: 1, casesPerfect: 1, checks: 8, passed: 8 });
    expect(EVAL_CASES.length).toBeGreaterThanOrEqual(10);
    expect(EVAL_CASES.every((c) => c.expected.length > 0)).toBe(true);
  });
});
