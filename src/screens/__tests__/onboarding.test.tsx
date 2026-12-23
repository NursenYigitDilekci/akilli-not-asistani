/// <reference types="node" />
/**
 * İlk kullanım göstergeleri (ADR-030). Gerçek (Node) SQLite; gezinme, giriş ve işleme sahte.
 * Sentetik veriler.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createCategory, listCategories } from '../../data/categoryRepository';
import { setAiConsent } from '../../data/consentRepository';
import type { AppDatabase } from '../../data/database';
import { emitDataChanged } from '../../data/dataEvents';
import { listPendingInputs } from '../../data/noteInputRepository';
import { getOnboardingData } from '../../data/onboardingRepository';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { EXAMPLE_TEXT, HINTS } from '../../domain/onboarding';
import { CategoryScreen } from '../CategoryScreen';
import { HomeScreen } from '../HomeScreen';

let mockDb: AppDatabase;
let mockAuth: { config: object | null; session: object | null; ready: boolean };
let mockId = 0;
const mockPush = jest.fn();
const mockProcessing = {
  state: {
    processorKind: 'remote',
    processingId: null,
    offline: false,
    blocked: null,
    lastOutcome: null,
    version: 0,
  },
  engine: 'claude',
  run: jest.fn(),
};

jest.mock('../../data/DatabaseProvider', () => ({ useDatabase: () => mockDb }));
jest.mock('../../auth/AuthProvider', () => ({ useAuth: () => mockAuth }));
jest.mock('../../processing/ProcessingProvider', () => ({ useProcessing: () => mockProcessing }));
jest.mock('../../components/VoiceInputButton', () => ({ VoiceInputButton: () => null }));
jest.mock('../../shortcuts/useQuickActions', () => ({ useQuickActions: () => undefined }));
jest.mock('../../ui/haptics', () => ({ tapFeedback: () => undefined }));
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockId}` }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: (...args: unknown[]) => mockPush(...args), navigate: jest.fn() },
    Link: () => null,
    Stack: { Screen: () => null },
    useLocalSearchParams: () => ({}),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

const T0 = '2026-12-20T10:00:00.000Z';

async function insertNote(id: string) {
  await mockDb.run(
    'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [id, 'Deneme notu', INBOX_CATEGORY_ID, T0, T0],
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockAuth = { config: {}, session: null, ready: true };
  mockDb = openNodeDatabase();
  await migrate(mockDb, () => T0);
});

describe('«Başlarken» kartı', () => {
  it('yeni kullanıcıda görünür ve girişe götürür', async () => {
    await render(<HomeScreen />);
    expect(await screen.findByText('Başlarken')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Giriş yap' }));
    expect(mockPush).toHaveBeenCalledWith('/account');
  });

  it('giriş yapılmış ama onay yoksa onay ekranına götürür', async () => {
    mockAuth.session = {};
    await render(<HomeScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Gör ve onayla' }));
    expect(mockPush).toHaveBeenCalledWith('/consent');
  });

  it('yalnız seçilen kategorileri, listedeki sırayla oluşturur', async () => {
    await render(<HomeScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Kategorilerini seç' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Ev' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Market' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Seçilenleri ekle (2)' }));
    expect(await screen.findByLabelText('Kategorilerini seç, tamamlandı')).toBeTruthy();
    expect((await listCategories(mockDb)).map((c) => c.name)).toEqual([
      'Gelen Kutusu',
      'Market',
      'Ev',
    ]);
  });

  it('örnek metni alana ekler, kaydetmez', async () => {
    await render(<HomeScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'İlk notunu yaz' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Örneği dene' }));
    expect(screen.getByDisplayValue(EXAMPLE_TEXT)).toBeTruthy();
    expect(await listPendingInputs(mockDb)).toEqual([]);
  });

  it('son adım bitince kapanır ve veri silinse de geri gelmez', async () => {
    mockAuth.session = {};
    await setAiConsent(mockDb, T0);
    await createCategory(mockDb, { id: 'm', name: 'Market', createdAt: T0 });
    await render(<HomeScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Örneği dene' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(screen.queryByText('Başlarken')).toBeNull());
    await waitFor(async () => expect((await getOnboardingData(mockDb)).finished).toBe(true));
    await mockDb.run('DELETE FROM categories WHERE is_inbox = 0');
    await act(async () => emitDataChanged());
    expect(screen.queryByText('Başlarken')).toBeNull();
  });

  it('«Gizle» kalıcıdır', async () => {
    const view = await render(<HomeScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Gizle' }));
    await waitFor(() => expect(screen.queryByText('Başlarken')).toBeNull());
    await view.unmount();
    expect((await getOnboardingData(mockDb)).finished).toBe(true);
  });
});

describe('tek seferlik ipuçları', () => {
  it('Gelen Kutusu ipucu not varken görünür, «Anladım» sonrası dönmez', async () => {
    await insertNote('n1');
    const view = await render(<CategoryScreen categoryId={INBOX_CATEGORY_ID} />);
    await screen.findByText(HINTS.inbox);
    await fireEvent.press(screen.getByRole('button', { name: 'Anladım' }));
    expect(screen.queryByText(HINTS.inbox)).toBeNull();
    await view.unmount();
    await render(<CategoryScreen categoryId={INBOX_CATEGORY_ID} />);
    await screen.findByText('Deneme notu');
    expect(screen.queryByText(HINTS.inbox)).toBeNull();
  });

  it('ayrılma ipucu ilk not oluşunca, kart kapalıyken görünür', async () => {
    await mockDb.run("INSERT INTO app_settings (key, value) VALUES ('onboarding_done', '1')");
    await render(<HomeScreen />);
    await screen.findByLabelText('Not metni');
    expect(screen.queryByText(HINTS.sorted)).toBeNull();
    await insertNote('n1');
    await act(async () => emitDataChanged());
    expect(await screen.findByText(HINTS.sorted)).toBeTruthy();
  });
});
