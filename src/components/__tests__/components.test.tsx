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
import { getSetting } from '../../data/settingsRepository';
import { listCategorySuggestions } from '../../data/suggestionRepository';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { addDays, localDateKey } from '../../domain/localDate';
import type { Note } from '../../domain/note';
import { NoteList } from '../NoteList';
import { ResurfaceCard } from '../ResurfaceCard';
import { SuggestionList } from '../SuggestionList';
import { TaskControls } from '../TaskControls';
import { TODAY_PANEL_OPEN_KEY, TodayPanel } from '../TodayPanel';

let mockDb: AppDatabase;
let mockPermission = true;
let mockMayBeLate = false;
const mockPush = jest.fn();

jest.mock('../../data/DatabaseProvider', () => ({ useDatabase: () => mockDb }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: (...args: unknown[]) => mockPush(...args), navigate: jest.fn() },
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null }));
jest.mock('../../notifications/expoReminderApi', () => ({
  requestReminderPermission: async () => mockPermission,
  remindersMayBeLate: async () => mockMayBeLate,
  requestExactReminders: async () => true,
  expoTaskReminderApi: {
    isPermitted: async () => true,
    listScheduledIds: async () => [],
    cancel: async () => undefined,
    scheduleAt: async () => undefined,
  },
}));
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
    remindAt: null,
    pinnedAt: null,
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
  mockPermission = true;
  mockMayBeLate = false;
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

describe('TaskControls (BL-03/05/21/24)', () => {
  it('Tür satırı paneli açar; Görev seçimi kaydedilir; notta Tamamlandı ve Hatırlatma yok', async () => {
    await insert(note({}));
    const onChanged = jest.fn();
    await render(<TaskControls note={note({})} onChanged={onChanged} />);
    expect(screen.queryByText('Tamamlandı')).toBeNull();
    expect(screen.queryByText('Hatırlatma')).toBeNull();
    expect(screen.queryByText('Görev')).toBeNull(); // Panel kapalı.
    await fireEvent.press(screen.getByLabelText('Tür: Not'));
    await fireEvent.press(screen.getByText('Görev'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' })));
    expect((await getNote(mockDb, 'n1'))?.kind).toBe('task');
    expect(screen.queryByText('Görev')).toBeNull(); // Seçince kapanır.
  });

  it('Tarih panelinden «Yarın» kaydedilir; elle tarih alanı yok', async () => {
    await insert(note({ kind: 'task' }));
    const onChanged = jest.fn();
    await render(<TaskControls note={note({ kind: 'task' })} onChanged={onChanged} />);
    expect(screen.getByText('Tamamlandı')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Tarih: Yok'));
    expect(screen.queryByPlaceholderText('GG.AA.YYYY')).toBeNull();
    await fireEvent.press(screen.getByText('Yarın'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect((await getNote(mockDb, 'n1'))?.dueDate).toBe(addDays(today, 1));
  });

  it('hatırlatma izin verilince kaydedilir ve kaldırılabilir', async () => {
    const task = note({ kind: 'task' });
    await insert(task);
    const onChanged = jest.fn();
    const { rerender } = await render(<TaskControls note={task} onChanged={onChanged} />);
    await fireEvent.press(screen.getByLabelText('Hatırlatma: Yok'));
    await fireEvent.press(screen.getByText('Yarın 09:00'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    const saved = await getNote(mockDb, 'n1');
    expect(saved?.remindAt).toBe(`${addDays(today, 1)}T09:00`);

    if (saved !== null) {
      await rerender(<TaskControls note={saved} onChanged={onChanged} />);
    }
    await fireEvent.press(screen.getByLabelText('Hatırlatma: Yarın 09:00'));
    await fireEvent.press(screen.getByText('Hatırlatmayı kaldır'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
    expect((await getNote(mockDb, 'n1'))?.remindAt).toBeNull();
  });

  it('Android kesin alarm izni yoksa gecikmeyi söyler ve izni açtırır', async () => {
    mockMayBeLate = true;
    const task = note({ kind: 'task' });
    await insert(task);
    const onChanged = jest.fn();
    await render(<TaskControls note={task} onChanged={onChanged} />);
    await fireEvent.press(screen.getByLabelText('Hatırlatma: Yok'));
    expect(await screen.findByText(/bir saate kadar gecikebilir/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Tam saatinde gelmesine izin ver'));
    await waitFor(() =>
      expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' })),
    );
  });

  it('bildirim izni yoksa hatırlatma kaydedilmez ve nedeni söylenir', async () => {
    mockPermission = false;
    const task = note({ kind: 'task' });
    await insert(task);
    const onChanged = jest.fn();
    await render(<TaskControls note={task} onChanged={onChanged} />);
    await fireEvent.press(screen.getByLabelText('Hatırlatma: Yok'));
    await fireEvent.press(screen.getByText('Yarın 09:00'));
    await waitFor(() =>
      expect(onChanged).toHaveBeenCalledWith({
        kind: 'error',
        message: expect.stringContaining('Bildirim izni yok'),
      }),
    );
    expect((await getNote(mockDb, 'n1'))?.remindAt).toBeNull();
  });
});

describe('TodayPanel (BL-22)', () => {
  const tasks = [
    note({ id: 'a', text: 'Fatura', kind: 'task', dueDate: addDays(today, -1) }),
    note({ id: 'b', text: 'Diş hekimi', kind: 'task', dueDate: today }),
    note({ id: 'c', text: 'Kitap iade', kind: 'task', dueDate: addDays(today, 3) }),
  ];

  it('kapalı başlar; açınca yalnız bugün ve gecikenler görünür, seçim hatırlanır', async () => {
    const { unmount } = await render(<TodayPanel tasks={tasks} today={today} onChanged={jest.fn()} />);
    expect(screen.queryByText('Fatura')).toBeNull();
    await fireEvent.press(screen.getByText('1 gecikmiş · 1 bugün'));
    expect(screen.getByText('Fatura')).toBeTruthy();
    expect(screen.getByText('Diş hekimi')).toBeTruthy();
    expect(screen.queryByText('Kitap iade')).toBeNull();
    await waitFor(async () => expect(await getSetting(mockDb, TODAY_PANEL_OPEN_KEY)).toBe('1'));

    await unmount();
    await render(<TodayPanel tasks={tasks} today={today} onChanged={jest.fn()} />);
    expect(await screen.findByText('Fatura')).toBeTruthy();
  });

  it('bugün veya geciken görev yoksa görünmez', async () => {
    await render(<TodayPanel tasks={tasks.slice(2)} today={today} onChanged={jest.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
