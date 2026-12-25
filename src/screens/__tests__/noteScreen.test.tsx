/// <reference types="node" />
/**
 * Not ekranı otomatik kayıt testleri (ADR-027). Gerçek (Node) SQLite; gezinme sahte. Sentetik veriler.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { createCategory } from '../../data/categoryRepository';
import type { AppDatabase } from '../../data/database';
import { emitDataChanged } from '../../data/dataEvents';
import { getNote } from '../../data/noteRepository';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { NoteScreen } from '../NoteScreen';

type Leave = (options: { repeat: () => void }) => void;

let mockDb: AppDatabase;
let mockPrevented = false;
let mockScheduled: string[] = [];
let mockLeave: Leave = () => undefined;
const mockBack = jest.fn();
const mockAllowLeave = jest.fn();

jest.mock('../../data/DatabaseProvider', () => ({ useDatabase: () => mockDb }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null }));
jest.mock('../../notifications/expoReminderApi', () => ({
  requestReminderPermission: async () => true,
  remindersMayBeLate: async () => false,
  expoTaskReminderApi: {
    isPermitted: async () => true,
    listScheduledIds: async () => mockScheduled,
    cancel: async (id: string) => {
      mockScheduled = mockScheduled.filter((item) => item !== id);
    },
    scheduleAt: async () => undefined,
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'yeni' }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    router: { back: () => mockBack() },
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    usePreventRemove: (prevent: boolean, callback: Leave) => {
      useEffect(() => {
        mockPrevented = prevent;
        mockLeave = callback;
      });
      return mockAllowLeave;
    },
  };
});

const T0 = '2026-12-20T10:00:00.000Z';
const stored = async () => (await getNote(mockDb, 'n1'))?.text;

beforeEach(async () => {
  jest.clearAllMocks();
  mockDb = openNodeDatabase();
  await migrate(mockDb, () => T0);
  await mockDb.run(
    'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    ['n1', 'Süt al', INBOX_CATEGORY_ID, T0, T0],
  );
  await render(<NoteScreen noteId="n1" />);
  await screen.findByDisplayValue('Süt al');
});

afterEach(() => jest.restoreAllMocks());

async function type(text: string) {
  await fireEvent.changeText(screen.getByLabelText('Not metni'), text);
}

describe('NoteScreen otomatik kayıt', () => {
  it('«Öne çıkar» anahtarı kaydedilir (BL-28)', async () => {
    await fireEvent(await screen.findByLabelText('Öne çıkar'), 'valueChange', true);
    expect(await screen.findByText('Yaz ekranında öne çıkarıldı.')).toBeTruthy();
    expect((await getNote(mockDb, 'n1'))?.pinnedAt).not.toBeNull();
  });

  it('yazmaya ara verince kaydeder; yazılan boşluk alandan silinmez', async () => {
    await type('Süt ve ekmek ');
    expect(mockPrevented).toBe(true);
    expect(await screen.findByText('Kaydedildi ✓', {}, { timeout: 3000 })).toBeTruthy();
    expect(await stored()).toBe('Süt ve ekmek');
    expect(screen.getByDisplayValue('Süt ve ekmek ')).toBeTruthy();
    expect(mockPrevented).toBe(false);
  });

  it('beklemeden çıkılırsa önce kaydeder, sonra çıkar', async () => {
    await type('Ekmek al');
    const repeat = jest.fn();
    await act(async () => mockLeave({ repeat }));
    await waitFor(() => expect(repeat).toHaveBeenCalledTimes(1));
    expect(await stored()).toBe('Ekmek al');
  });

  it('kayıt sonrası eski metne dönülürse o da kaydedilir', async () => {
    await type('Ekmek al');
    await screen.findByText('Kaydedildi ✓', {}, { timeout: 3000 });
    await type('Süt al');
    expect(mockPrevented).toBe(true);
    await screen.findByText('Kaydedildi ✓', {}, { timeout: 3000 });
    expect(await stored()).toBe('Süt al');
  });

  it('kaydedilemezse metin durur ve çıkmadan önce sorulur', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.spyOn(mockDb, 'run').mockRejectedValue(new Error('disk'));
    await type('Ekmek al');
    const repeat = jest.fn();
    await act(async () => mockLeave({ repeat }));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(repeat).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Ekmek al')).toBeTruthy();
    expect(screen.getByText('Tekrar dene')).toBeTruthy();
  });

  it('boş metin kaydedilmez; alandan çıkınca önceki metin döner', async () => {
    await type('  ');
    expect(screen.getByText(/Boş not kaydedilmez/)).toBeTruthy();
    await fireEvent(screen.getByLabelText('Not metni'), 'blur');
    expect(await screen.findByDisplayValue('Süt al')).toBeTruthy();
    expect(await stored()).toBe('Süt al');
  });

  it('silinirken bekleyen metin kaydedilmez ve çıkış engellenmez', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    await type('Ekmek al');
    await fireEvent.press(screen.getByText('Notu sil'));
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(mockAllowLeave).toHaveBeenCalledTimes(1);
    expect(await stored()).toBeUndefined();
  });
});

describe('NoteScreen satırları (BL-24)', () => {
  it('Kategori satırı paneli açar; seçilen kategoriye taşır ve panel kapanır', async () => {
    await createCategory(mockDb, { id: 'ev', name: 'Ev', createdAt: T0 });
    await act(async () => emitDataChanged());
    await fireEvent.press(await screen.findByLabelText('Kategori: Kategorisiz'));
    await fireEvent.press(await screen.findByText('Ev'));
    expect(await screen.findByLabelText('Kategori: Ev')).toBeTruthy();
    expect(screen.queryByLabelText('Paneli kapat')).toBeNull();
    expect((await getNote(mockDb, 'n1'))?.categoryId).toBe('ev');
  });

  it('not silinince kurulu hatırlatması da kaldırılır (BL-21)', async () => {
    mockScheduled = ['note-reminder-1800000000000-n1', 'inbox-reminder'];
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    await fireEvent.press(screen.getByText('Notu sil'));
    await waitFor(() => expect(mockScheduled).toEqual(['inbox-reminder']));
  });
});
