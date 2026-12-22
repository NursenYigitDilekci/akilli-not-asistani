/// <reference types="node" />
/**
 * Sekme ekranları render testleri (ADR-026). Gerçek (Node) SQLite; gezinme sahte. Sentetik veriler.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ActionSheetIOS, Alert } from 'react-native';

import { createCategory } from '../../data/categoryRepository';
import type { AppDatabase } from '../../data/database';
import { migrate } from '../../data/schema';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { addDays, localDateKey } from '../../domain/localDate';
import { UndoProvider } from '../../components/UndoBar';
import { NotesScreen } from '../NotesScreen';
import { TasksScreen } from '../TasksScreen';

let mockDb: AppDatabase;
const mockPush = jest.fn();

jest.mock('../../data/DatabaseProvider', () => ({ useDatabase: () => mockDb }));
// Simge yazı tipi yükleyicisi (expo-font → expo-asset) Node'da gereksiz; simge boş görünüm olur.
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    router: { push: (...args: unknown[]) => mockPush(...args), navigate: jest.fn() },
    Link: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

const T0 = '2026-12-20T10:00:00.000Z';
const today = localDateKey(new Date());

async function insertNote(
  id: string,
  text: string,
  options: { kind?: 'note' | 'task'; dueDate?: string | null; categoryId?: string } = {},
) {
  await mockDb.run(
    `INSERT INTO notes (id, text, category_id, created_at, updated_at, kind, due_date)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, text, options.categoryId ?? 'm', T0, T0, options.kind ?? 'note', options.dueDate ?? null],
  );
}

beforeEach(async () => {
  mockDb = openNodeDatabase();
  await migrate(mockDb, () => T0);
  await createCategory(mockDb, { id: 'm', name: 'Market', createdAt: T0 });
  mockPush.mockClear();
});

describe('TasksScreen', () => {
  it('açık görevleri gruplar; notları ve boş grupları göstermez', async () => {
    await insertNote('t1', 'Faturayı öde', { kind: 'task', dueDate: addDays(today, -2) });
    await insertNote('t2', 'Süt al', { kind: 'task', dueDate: today });
    await insertNote('t3', 'Kitap iade', { kind: 'task' });
    await insertNote('n1', 'Toplantı güzeldi');

    await render(<TasksScreen />);

    expect(await screen.findByText('Gecikti · 1')).toBeTruthy();
    expect(screen.getByText('Bugün · 1')).toBeTruthy();
    // Başlık «Gecikti» dediği için satırda yinelenmez.
    expect(screen.queryByText(/Gecikti · \D/)).toBeNull();
    expect(screen.getByText('Tarihsiz · 1')).toBeTruthy();
    expect(screen.queryByText(/Yakında/)).toBeNull();
    expect(screen.getByText('Süt al')).toBeTruthy();
    expect(screen.queryByText('Toplantı güzeldi')).toBeNull();
  });

  it('tamamlanan görev listeden çıkar; «Geri al» geri getirir (ADR-027)', async () => {
    await insertNote('t1', 'Süt al', { kind: 'task', dueDate: today });
    await render(
      <UndoProvider>
        <TasksScreen />
      </UndoProvider>,
    );

    await fireEvent.press(await screen.findByRole('checkbox'));
    expect(await screen.findByText(/Açık görevin yok/, {}, { timeout: 3000 })).toBeTruthy();

    await fireEvent.press(screen.getByText('Geri al'));
    expect(await screen.findByText('Süt al')).toBeTruthy();
    expect(screen.queryByText('Görev tamamlandı')).toBeNull();
    expect(await mockDb.getFirst('SELECT completed_at FROM notes')).toEqual({ completed_at: null });
  });

  it('görev yoksa sakin boş durum gösterir', async () => {
    await render(<TasksScreen />);
    expect(await screen.findByText(/Açık görevin yok/)).toBeTruthy();
  });
});

describe('NotesScreen', () => {
  it('önce kategorileri sayılarıyla gösterir; dokununca kategori ekranı açılır', async () => {
    await insertNote('n1', 'Ekmek al');

    await render(<NotesScreen />);

    const market = await screen.findByLabelText('Market, 1 not');
    expect(screen.getByLabelText('Gelen Kutusu, 0 not')).toBeTruthy();
    expect(screen.queryByText('Ekmek al')).toBeNull();
    await fireEvent.press(market);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/category/[id]', params: { id: 'm' } });
  });

  it('«Son notlar» seçilince notlar kategoriye göre gruplu görünür', async () => {
    await insertNote('n1', 'Ekmek al');
    await insertNote('n2', 'Fikir: kitap kulübü', { categoryId: 'inbox' });

    await render(<NotesScreen />);
    await screen.findByLabelText('Market, 1 not');
    await fireEvent.press(screen.getByRole('tab', { name: 'Son notlar' }));

    expect(await screen.findByText('Ekmek al')).toBeTruthy();
    expect(screen.queryByLabelText('Market, 1 not')).toBeNull();
    const headers = screen.getAllByRole('header').map((h) => h.props.children);
    expect(headers).toEqual(['Notlar', 'Gelen Kutusu', 'Market']);
  });

  it('yalnız açık görev varken «Son notlar» nedenini söyler', async () => {
    await insertNote('t1', 'Süt al', { kind: 'task' });
    await render(<NotesScreen />);
    await screen.findByLabelText('Market, 1 not');
    await fireEvent.press(screen.getByRole('tab', { name: 'Son notlar' }));
    expect(await screen.findByText(/1 açık görev Yapılacaklar'da/)).toBeTruthy();
    expect(screen.queryByText(/Henüz not yok/)).toBeNull();
  });

  it('«Tümünü sil» onaydan sonra yalnız görünen notları siler', async () => {
    await insertNote('n1', 'Ekmek al');
    await insertNote('t1', 'Açık görev', { kind: 'task' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });

    await render(<NotesScreen />);
    await screen.findByLabelText('Market, 2 not');
    await fireEvent.press(screen.getByRole('tab', { name: 'Son notlar' }));
    const sheet = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation((_options, callback) => callback(0));
    await fireEvent.press(await screen.findByLabelText('Son notlar seçenekleri'));
    expect(sheet.mock.calls[0][0].options[0]).toBe('Tümünü sil (1)');
    sheet.mockRestore();

    expect(alert).toHaveBeenCalledWith('Tümünü sil', expect.stringContaining('1 not'), expect.any(Array));
    expect(await screen.findByText(/1 açık görev Yapılacaklar'da/)).toBeTruthy();
    const remaining = await mockDb.getAll<{ id: string }>('SELECT id FROM notes');
    expect(remaining.map((r) => r.id)).toEqual(['t1']);
    alert.mockRestore();
  });
});
