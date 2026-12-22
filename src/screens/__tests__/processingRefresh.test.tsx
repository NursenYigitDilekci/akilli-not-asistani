/// <reference types="node" />
/**
 * İşleme, sekme açıkken biterse listeler kendiliğinden yenilenir. Gerçek (Node) SQLite ve yerel mock
 * işlemci; gezinme ve kimlik doğrulama sahte. Sentetik veriler.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { AppDatabase } from '../../data/database';
import { createPendingInput } from '../../data/noteInputRepository';
import { migrate } from '../../data/schema';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { ProcessingProvider } from '../../processing/ProcessingProvider';
import { NotesScreen } from '../NotesScreen';
import { TasksScreen } from '../TasksScreen';

let mockDb: AppDatabase;
const mockAuth = { config: null, client: null, ready: true, session: null };
let mockId = 0;

jest.mock('../../data/DatabaseProvider', () => ({ useDatabase: () => mockDb }));
jest.mock('../../auth/AuthProvider', () => ({ useAuth: () => mockAuth }));
jest.mock('expo-crypto', () => ({ randomUUID: () => `not-${++mockId}` }));
jest.mock('expo-network', () => ({ getNetworkStateAsync: async () => ({}) }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: jest.fn(), navigate: jest.fn() },
    Link: () => null,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

const SLOW = { timeout: 4000 };

beforeEach(async () => {
  mockDb = openNodeDatabase();
  await migrate(mockDb);
});

async function pending(rawText: string) {
  await createPendingInput(mockDb, { id: 'g1', rawText, createdAt: new Date().toISOString() });
}

it('Son notlar açıkken işlenen not listede belirir', async () => {
  await pending('Toplantı güzeldi');
  await render(
    <ProcessingProvider>
      <NotesScreen />
    </ProcessingProvider>,
  );
  await fireEvent.press(screen.getByRole('tab', { name: 'Son notlar' }));
  expect(await screen.findByText(/Henüz not yok/)).toBeTruthy();
  expect(await screen.findByText('Toplantı güzeldi', {}, SLOW)).toBeTruthy();
});

it('Yapılacaklar açıkken işlenen görev listede belirir', async () => {
  await pending('Süt al');
  await render(
    <ProcessingProvider>
      <TasksScreen />
    </ProcessingProvider>,
  );
  expect(await screen.findByText(/Açık görevin yok/)).toBeTruthy();
  expect(await screen.findByText('Süt al', {}, SLOW)).toBeTruthy();
});
