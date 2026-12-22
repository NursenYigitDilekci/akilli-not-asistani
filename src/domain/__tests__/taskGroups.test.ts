import type { Note } from '../note';
import { countDueNow, groupOpenTasks } from '../taskGroups';

const TODAY = '2026-12-21';

function task(id: string, dueDate: string | null): Note {
  return {
    id,
    text: `Görev ${id}`,
    categoryId: 'c',
    categoryName: 'Kategori',
    categoryColorIndex: 0,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    kind: 'task',
    dueDate,
    completedAt: null,
    suggestedCategory: null,
  };
}

describe('groupOpenTasks', () => {
  it('görevleri Gecikti / Bugün / Yakında / Tarihsiz sırasıyla gruplar, sırayı korur', () => {
    const groups = groupOpenTasks(
      [
        task('a', '2026-12-19'),
        task('b', '2026-12-21'),
        task('c', '2026-12-22'),
        task('d', '2027-01-15'),
        task('e', null),
        task('f', '2026-12-21'),
      ],
      TODAY,
    );
    expect(groups.map((g) => [g.title, g.tasks.map((t) => t.id)])).toEqual([
      ['Gecikti', ['a']],
      ['Bugün', ['b', 'f']],
      ['Yakında', ['c', 'd']],
      ['Tarihsiz', ['e']],
    ]);
  });

  it('boş grupları döndürmez', () => {
    expect(groupOpenTasks([task('e', null)], TODAY).map((g) => g.key)).toEqual(['undated']);
    expect(groupOpenTasks([], TODAY)).toEqual([]);
  });

  it('countDueNow bugün ve geciken görevleri sayar', () => {
    expect(
      countDueNow([task('a', '2026-12-01'), task('b', TODAY), task('c', '2026-12-25'), task('d', null)], TODAY),
    ).toBe(2);
  });
});
