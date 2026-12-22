import type { Note } from './note';

export type NoteCategoryGroup = {
  categoryId: string;
  categoryName: string;
  colorIndex: number;
  notes: Note[];
};

/**
 * Notları kategoriye göre gruplar (Notlar → Son notlar, ADR-026 güncellemesi). Gelen Kutusu en
 * üstte, diğerleri ada göre (Türkçe sıralama). Grup içinde gelen sıra (en yeni önce) korunur.
 */
export function groupNotesByCategory(
  notes: readonly Note[],
  inboxCategoryId: string,
): NoteCategoryGroup[] {
  const groups = new Map<string, NoteCategoryGroup>();
  for (const note of notes) {
    let group = groups.get(note.categoryId);
    if (group === undefined) {
      group = {
        categoryId: note.categoryId,
        categoryName: note.categoryName,
        colorIndex: note.categoryColorIndex,
        notes: [],
      };
      groups.set(note.categoryId, group);
    }
    group.notes.push(note);
  }
  return [...groups.values()].sort((a, b) => {
    if (a.categoryId === inboxCategoryId) {
      return -1;
    }
    if (b.categoryId === inboxCategoryId) {
      return 1;
    }
    return a.categoryName.localeCompare(b.categoryName, 'tr');
  });
}
