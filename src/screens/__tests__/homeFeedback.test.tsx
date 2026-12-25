/// <reference types="node" />
/**
 * Yaz ekranının geri bildirimi ve taslağı (ADR-031). Gerçek (Node) SQLite; gezinme, giriş ve işleme
 * sahte. Sentetik veriler.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { AppDatabase } from '../../data/database';
import { getDraft, saveDraft } from '../../data/draftRepository';
import { createPendingInput, listPendingInputs } from '../../data/noteInputRepository';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import { MAX_AI_TEXT_LENGTH } from '../../domain/noteInput';
import type { QueueState } from '../../processing/processingQueue';
import { UndoProvider } from '../../components/UndoBar';
import { CategoryScreen } from '../CategoryScreen';
import { HomeScreen } from '../HomeScreen';
import { SearchScreen } from '../SearchScreen';

let mockDb: AppDatabase;
let mockId = 0;
const mockPush = jest.fn();
let mockState: QueueState;

jest.mock('../../data/DatabaseProvider', () => ({ useDatabase: () => mockDb }));
jest.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ config: {}, session: null, ready: true }),
}));
jest.mock('../../processing/ProcessingProvider', () => ({
  useProcessing: () => ({ state: mockState, engine: 'claude', run: mockRun }),
}));
const mockRun = () => undefined;
jest.mock('../../components/VoiceInputButton', () => ({ VoiceInputButton: () => null }));
jest.mock('../../shortcuts/useQuickActions', () => ({ useQuickActions: () => undefined }));
jest.mock('../../ui/haptics', () => ({ tapFeedback: () => undefined }));
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockId}` }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: (...args: unknown[]) => mockPush(...args), navigate: jest.fn() },
    Link: () => null,
    Stack: { Screen: () => null },
    useLocalSearchParams: () => ({}),
    useNavigation: () => ({ addListener: () => () => undefined }),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

const T0 = '2026-12-25T10:00:00.000Z';

beforeEach(async () => {
  jest.clearAllMocks();
  mockId = 0;
  mockState = {
    processorKind: 'remote',
    processingId: null,
    offline: false,
    blocked: null,
    lastOutcome: null,
    version: 0,
  };
  mockDb = openNodeDatabase();
  await migrate(mockDb, () => T0);
  await mockDb.run("INSERT INTO app_settings (key, value) VALUES ('onboarding_done', '1')");
});

const field = () => screen.getByLabelText('Not metni');

describe('taslak', () => {
  it('kaydedilmemiş metin ekran yeniden açılınca geri gelir', async () => {
    const view = await render(<HomeScreen />);
    await fireEvent.changeText(field(), 'Yarım kalan düşünce');
    await waitFor(async () => expect(await getDraft(mockDb)).toBe('Yarım kalan düşünce'), {
      timeout: 3000,
    });
    await view.unmount();
    await render(<HomeScreen />);
    expect(await screen.findByDisplayValue('Yarım kalan düşünce')).toBeTruthy();
    expect(await listPendingInputs(mockDb)).toEqual([]);
  });

  it('kaydedilince silinir', async () => {
    await saveDraft(mockDb, 'Süt al');
    await render(<HomeScreen />);
    await screen.findByDisplayValue('Süt al');
    await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(field().props.value).toBe(''));
    expect(await getDraft(mockDb)).toBe('');
    expect(await listPendingInputs(mockDb)).toHaveLength(1);
  });
});

describe('mesajlar', () => {
  it('girişsizken «ayrılıyor» denmez; «Giriş yap» düğmesi hesaba götürür', async () => {
    mockState.blocked = 'signed_out';
    await render(<HomeScreen />);
    await fireEvent.changeText(field(), 'Süt al');
    await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText(/Telefonunda bekliyor/)).toBeTruthy();
    expect(screen.queryByText(/ayrılıyor/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Giriş yap' }));
    expect(mockPush).toHaveBeenCalledWith('/account');
  });

  it('işlenemeyen giriş not olarak kaydedilince hata kalkar, not görünür', async () => {
    await createPendingInput(mockDb, { id: 'g', rawText: 'Uzun liste', createdAt: T0 });
    await mockDb.run("UPDATE note_inputs SET status = 'failed', last_error = 'malformed'");
    mockState.lastOutcome = { kind: 'failed', inputId: 'g', reason: 'malformed' };
    await render(<HomeScreen />);
    expect(await screen.findByText(/Yazdığın kaybolmadı/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Not olarak kaydet'));
    expect(await screen.findByText('Not olarak kaydedildi')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/Yazdığın kaybolmadı/)).toBeNull());
    await fireEvent.press(await screen.findByText('Uzun liste'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/note/[id]', params: { id: 'id-1' } });
  });

  it('işlenen girişin notları altta görünür ve açılır', async () => {
    await mockDb.run(
      'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      ['n1', 'Pano yap', INBOX_CATEGORY_ID, T0, T0],
    );
    mockState.lastOutcome = {
      kind: 'applied',
      inputId: 'g',
      created: 1,
      inInbox: 1,
      noteIds: ['n1'],
    };
    await render(<HomeScreen />);
    await fireEvent.press(await screen.findByText('Pano yap'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/note/[id]', params: { id: 'n1' } });
  });

  it('çok uzun metinde uyarır; kartta «Tekrar dene» sunulmaz', async () => {
    const long = 'a'.repeat(MAX_AI_TEXT_LENGTH + 1);
    await createPendingInput(mockDb, { id: 'g', rawText: long, createdAt: T0 });
    await mockDb.run("UPDATE note_inputs SET status = 'failed', last_error = 'malformed'");
    await render(<HomeScreen />);
    expect(await screen.findByText('Not olarak kaydet')).toBeTruthy();
    expect(screen.queryByText('Tekrar dene')).toBeNull();
    await fireEvent.changeText(field(), long);
    expect(screen.getByText(/iki parça halinde kaydet/)).toBeTruthy();
  });
});

it('öne çıkanlar Yaz ekranında görünür; ilk üçü, istenirse tümü (BL-28)', async () => {
  for (const n of [1, 2, 3, 4]) {
    await mockDb.run(
      'INSERT INTO notes (id, text, category_id, created_at, updated_at, pinned_at) VALUES (?, ?, ?, ?, ?, ?)',
      [`p${n}`, `Önemli ${n}`, INBOX_CATEGORY_ID, T0, T0, `2026-12-2${n}T10:00:00.000Z`],
    );
  }
  await render(<HomeScreen />);
  expect(await screen.findByText('Önemli 4')).toBeTruthy();
  expect(screen.queryByText('Önemli 1')).toBeNull();
  await fireEvent.press(screen.getByText('Tümü (4)'));
  expect(screen.getByText('Önemli 1')).toBeTruthy();
});

it('arama, henüz ayrılmamış girişi de bulur', async () => {
  await createPendingInput(mockDb, { id: 'g', rawText: 'Yarın pano yapılacak', createdAt: T0 });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Arama metni'), 'pano');
  expect(await screen.findByText('Henüz notlara ayrılmadı')).toBeTruthy();
  expect(screen.getByText('Yarın pano yapılacak')).toBeTruthy();
});

it('«Tümünü sil» sonrası «Geri al» notları geri getirir', async () => {
  await mockDb.run(
    'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    ['n1', 'Pano yap', INBOX_CATEGORY_ID, T0, T0],
  );
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
    buttons?.find((b) => b.style === 'destructive')?.onPress?.();
  });
  await render(
    <UndoProvider>
      <CategoryScreen categoryId={INBOX_CATEGORY_ID} />
    </UndoProvider>,
  );
  await fireEvent.press(await screen.findByText('Tümünü sil (1)'));
  await waitFor(() => expect(screen.queryByText('Pano yap')).toBeNull());
  await act(async () => {
    await fireEvent.press(await screen.findByText('Geri al'));
  });
  expect(await screen.findByText('Pano yap')).toBeTruthy();
  alert.mockRestore();
});
