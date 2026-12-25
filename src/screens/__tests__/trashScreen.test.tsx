/// <reference types="node" />
/** Çöp kutusu (BL-29, ADR-033). Gerçek (Node) SQLite; sentetik veriler. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { AppDatabase } from '../../data/database';
import { wipeLocalData } from '../../data/localDataRepository';
import { deleteNote, listNotesByCategory, searchNotes } from '../../data/noteRepository';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { countTrash, listTrash, purgeTrash } from '../../data/trashRepository';
import { trashRemainingLabel } from '../../domain/trash';
import { TrashScreen } from '../TrashScreen';

let mockDb: AppDatabase;
let mockId = 0;

jest.mock('../../data/DatabaseProvider', () => ({ useDatabase: () => mockDb }));
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockId}` }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

beforeEach(async () => {
  mockId = 0;
  mockDb = openNodeDatabase();
  await migrate(mockDb, () => daysAgo(60));
  for (const [id, text, trashedDaysAgo] of [
    ['n1', 'Süt al', 1],
    ['n2', 'Pano yap', 29.5],
    ['n3', 'Eski not', 31],
  ] as const) {
    await mockDb.run(
      'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [id, text, INBOX_CATEGORY_ID, daysAgo(50), daysAgo(50)],
    );
    await deleteNote(mockDb, id, daysAgo(trashedDaysAgo));
  }
});

it('silinen not listede ve aramada görünmez; 30 günü geçen kalıcı silinir', async () => {
  expect(await listNotesByCategory(mockDb, INBOX_CATEGORY_ID)).toEqual([]);
  expect(await searchNotes(mockDb, 'süt')).toEqual([]);
  expect((await listTrash(mockDb)).map((n) => n.id)).toEqual(['n1', 'n2']);
  await purgeTrash(mockDb, new Date());
  expect(await mockDb.getAll('SELECT id FROM trashed_notes ORDER BY id')).toEqual([
    { id: 'n1' },
    { id: 'n2' },
  ]);
  const now = new Date('2026-12-25T10:00:00.000Z');
  expect(trashRemainingLabel('2026-12-24T10:00:00.000Z', now)).toBe('29 gün içinde kalıcı silinir');
  expect(trashRemainingLabel('2026-11-25T12:00:00.000Z', now)).toBe('1 gün içinde kalıcı silinir');
  expect(trashRemainingLabel('2026-12-25T09:59:00.000Z', now)).toBe('30 gün içinde kalıcı silinir');
});

it('cihaz verisi silinince çöp kutusu da boşalır', async () => {
  await wipeLocalData(mockDb);
  expect(await mockDb.getAll('SELECT id FROM trashed_notes')).toEqual([]);
});

it('«Geri getir» notu geri koyar; «boşalt» onaydan sonra kalıcı siler', async () => {
  let confirm = false;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
    if (confirm) {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    }
  });
  await render(<TrashScreen />);
  await screen.findByText('Süt al');
  await fireEvent.press(screen.getAllByText('Geri getir')[0]);
  await waitFor(() => expect(screen.queryByText('Süt al')).toBeNull());
  expect((await listNotesByCategory(mockDb, INBOX_CATEGORY_ID)).map((n) => n.id)).toEqual(['id-1']);

  await fireEvent.press(await screen.findByText('Çöp kutusunu boşalt (1)'));
  expect(await countTrash(mockDb)).toBe(1);
  confirm = true;
  await fireEvent.press(screen.getByText('Çöp kutusunu boşalt (1)'));
  expect(await screen.findByText('Çöp kutusu boş.')).toBeTruthy();
  expect(await countTrash(mockDb)).toBe(0);
  alert.mockRestore();
});
