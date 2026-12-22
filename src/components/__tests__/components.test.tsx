/// <reference types="node" />
/**
 * Ekran bileşeni render testleri (BL-17). Bileşenler gerçek (Node) SQLite ile çalışır; yalnız gezinme
 * ve kimlik üretimi sahtedir. Sentetik örnek veriler; gerçek kullanıcı notu değildir.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createCategory } from '../../data/categoryRepository';
import type { AppDatabase } from '../../data/database';
import { getNote, type ResurfacedNote } from '../../data/noteRepository';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { listCategorySuggestions } from '../../data/suggestionRepository';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { addDays, localDateKey } from '../../domain/localDate';
import type { Note } from '../../domain/note';
import { NoteList } from '../NoteList';
import { ResurfaceCard } from '../ResurfaceCard';
import { SuggestionList } from '../SuggestionList';
import { TaskControls } from '../TaskControls';

let mockDb: AppDatabase;
const mockPush = jest.fn();

jest.mock('../../data/DatabaseProvider', () => ({ useDatabase: () => mockDb }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'yeni-kategori' }));

const T0 = '2026-12-20T10:00:00.000Z';
const today = localDateKey(new Date());

function note(overrides: Partial<Note>): Note {
  return {
    id: 'n1',
    text: 'Süt al',
    categoryId: 'm',
    categoryName: 'Market',
    categoryColorIndex: 0,
    createdAt: T0,
    updatedAt: T0,
    kind: 'note',
    dueDate: null,
    completedAt: null,
    suggestedCategory: null,
    ...overrides,
  };
}

async function insert(n: Note) {
  await mockDb.run(
    `INSERT INTO notes (id, text, category_id, created_at, updated_at, kind, due_date, completed_at, suggested_category)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [n.id, n.text, n.categoryId, n.createdAt, n.updatedAt, n.kind, n.dueDate, n.completedAt, n.suggestedCategory],
  );
}

beforeEach(async () => {
  mockDb = openNodeDatabase();
  await migrate(mockDb, () => T0);
  await createCategory(mockDb, { id: 'm', name: 'Market', createdAt: T0 });
  mockPush.mockClear();
});

afterEach(async () => {
  await mockDb.close();
});

describe('NoteList', () => {
  it('boş listede mesaj gösterir', async () => {
    await render(<NoteList notes={[]} emptyMessage="Bu kategoride not yok." />);
    expect(screen.getByText('Bu kategoride not yok.')).toBeTruthy();
  });

  it('nota dokununca not ekranını açar; notta onay kutusu yok', async () => {
    await render(<NoteList notes={[note({})]} emptyMessage="" />);
    expect(screen.queryByRole('checkbox')).toBeNull();
    await fireEvent.press(screen.getByText('Süt al'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/note/[id]', params: { id: 'n1' } });
  });

  it('görevi onay kutusuyla tamamlar ve listeyi yeniler (BL-04)', async () => {
    const task = note({ kind: 'task' });
    await insert(task);
    const onChanged = jest.fn();
    await render(<NoteList notes={[task]} emptyMessage="" onChanged={onChanged} />);
    const box = screen.getByRole('checkbox');
    expect(box.props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(box);
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect((await getNote(mockDb, 'n1'))?.completedAt).not.toBeNull();
  });

  it('geçmiş tarihli açık görevi «Gecikti» gösterir; tamamlanmışta göstermez (BL-05)', async () => {
    const yesterday = addDays(today, -1);
    const { rerender } = await render(
      <NoteList notes={[note({ kind: 'task', dueDate: yesterday })]} emptyMessage="" />,
    );
    expect(screen.getByText('Gecikti · Dün')).toBeTruthy();
    await rerender(
      <NoteList
        notes={[note({ kind: 'task', dueDate: yesterday, completedAt: T0 })]}
        emptyMessage=""
      />,
    );
    expect(screen.queryByText(/Gecikti/)).toBeNull();
    expect(screen.getByText('Dün')).toBeTruthy();
  });

  it('AI önerisini yalnız Gelen Kutusu notunda gösterir (BL-07)', async () => {
    await render(
      <NoteList
        notes={[
          note({ id: 'a', categoryId: INBOX_CATEGORY_ID, suggestedCategory: 'Spor' }),
          note({ id: 'b', text: 'Ekmek al', suggestedCategory: 'Gıda' }),
        ]}
        emptyMessage=""
      />,
    );
    expect(screen.getByText('Öneri: Spor')).toBeTruthy();
    expect(screen.queryByText('Öneri: Gıda')).toBeNull();
  });
});

describe('SuggestionList (BL-07)', () => {
  it('yeni kategori önerisini onaylayınca kategori oluşur ve notlar taşınır', async () => {
    await insert(note({ id: 'a', text: 'Koşu', categoryId: INBOX_CATEGORY_ID, suggestedCategory: 'Spor' }));
    await insert(note({ id: 'b', text: 'Yüzme', categoryId: INBOX_CATEGORY_ID, suggestedCategory: 'spor' }));
    const suggestions = await listCategorySuggestions(mockDb);
    const onChanged = jest.fn();
    await render(<SuggestionList suggestions={suggestions} onChanged={onChanged} />);
    expect(screen.getByText(/2 not için yeni kategori/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Oluştur ve taşı'));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect((await getNote(mockDb, 'a'))?.categoryName).toBe('spor');
    expect((await getNote(mockDb, 'b'))?.categoryId).toBe('yeni-kategori');
  });

  it('mevcut kategori için «Taşı» der; «Yoksay» notları Gelen Kutusu’nda bırakır', async () => {
    await insert(note({ id: 'a', text: 'Ekmek', categoryId: INBOX_CATEGORY_ID, suggestedCategory: 'market' }));
    const suggestions = await listCategorySuggestions(mockDb);
    const onChanged = jest.fn();
    await render(<SuggestionList suggestions={suggestions} onChanged={onChanged} />);
    expect(screen.getByText('Taşı')).toBeTruthy();
    await fireEvent.press(screen.getByText('Yoksay'));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(await getNote(mockDb, 'a')).toMatchObject({
      categoryId: INBOX_CATEGORY_ID,
      suggestedCategory: null,
    });
  });
});

describe('ResurfaceCard (BL-18)', () => {
  it('yaşı gösterir, dokununca notu açar, «Bugün gizle» geri çağırır', async () => {
    const item: ResurfacedNote = { note: note({}), ageDays: 9 };
    const onHide = jest.fn();
    await render(<ResurfaceCard item={item} onHideToday={onHide} />);
    expect(screen.getByText(/Hatırlıyor musun\?/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Süt al'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/note/[id]', params: { id: 'n1' } });
    await fireEvent.press(screen.getByText('Bugün gizle'));
    expect(onHide).toHaveBeenCalledTimes(1);
  });
});

describe('TaskControls (BL-03/05)', () => {
  it('Görev seçimi kaydedilir; notta Tamamlandı kutusu görünmez', async () => {
    await insert(note({}));
    const onChanged = jest.fn();
    await render(<TaskControls note={note({})} onChanged={onChanged} />);
    expect(screen.queryByText('Tamamlandı')).toBeNull();
    await fireEvent.press(screen.getByText('Görev'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' })));
    expect((await getNote(mockDb, 'n1'))?.kind).toBe('task');
  });

  it('«Yarın» tarihi kaydeder; geçersiz tarih yazımı reddedilir', async () => {
    await insert(note({ kind: 'task' }));
    const onChanged = jest.fn();
    await render(<TaskControls note={note({ kind: 'task' })} onChanged={onChanged} />);
    expect(screen.getByText('Tamamlandı')).toBeTruthy();
    await fireEvent.press(screen.getByText('Yarın'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect((await getNote(mockDb, 'n1'))?.dueDate).toBe(addDays(today, 1));

    await fireEvent.changeText(screen.getByPlaceholderText('GG.AA.YYYY'), '31.02.2027');
    await fireEvent.press(screen.getByText('Uygula'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
    expect(onChanged).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'error' }));
    expect((await getNote(mockDb, 'n1'))?.dueDate).toBe(addDays(today, 1));
  });
});
