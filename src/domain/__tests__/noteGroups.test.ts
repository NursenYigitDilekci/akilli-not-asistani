import type { Note } from '../note';
import { groupNotesByCategory } from '../noteGroups';

function note(id: string, categoryId: string, categoryName: string): Note {
  return {
    id,
    text: `Not ${id}`,
    categoryId,
    categoryName,
    categoryColorIndex: 0,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    kind: 'note',
    dueDate: null,
    completedAt: null,
    suggestedCategory: null,
    remindAt: null,
    pinnedAt: null,
  };
}

describe('groupNotesByCategory', () => {
  it('Gelen Kutusu üstte, diğerleri Türkçe ada göre; grup içi sıra korunur', () => {
    const groups = groupNotesByCategory(
      [
        note('1', 'z', 'Şehir'),
        note('2', 'inbox', 'Gelen Kutusu'),
        note('3', 'c', 'Çocuk'),
        note('4', 'z', 'Şehir'),
        note('5', 'm', 'Market'),
      ],
      'inbox',
    );
    expect(groups.map((g) => [g.categoryName, g.notes.map((n) => n.id)])).toEqual([
      ['Gelen Kutusu', ['2']],
      ['Çocuk', ['3']],
      ['Market', ['5']],
      ['Şehir', ['1', '4']],
    ]);
  });

  it('boş listede grup yok', () => {
    expect(groupNotesByCategory([], 'inbox')).toEqual([]);
  });
});
