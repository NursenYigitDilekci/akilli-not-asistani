/**
 * Bildirime dokununca açılan ekran (BL-06, BL-15, BL-21). Bildirim modülü ve gezinme sahtedir.
 */
import { act, render } from '@testing-library/react-native';

import { INBOX_REMINDER_ID } from '../inboxReminderSync';
import { ReminderKeeper } from '../ReminderKeeper';

let mockTap: (identifier: string) => void = () => undefined;
let mockReady = true;
const mockPush = jest.fn();
const mockNavigate = jest.fn();

jest.mock('../../data/DatabaseProvider', () => ({ useDatabase: () => ({}) }));
jest.mock('../inboxReminderSync', () => ({
  ...jest.requireActual('../inboxReminderSync'),
  syncInboxReminder: async () => undefined,
}));
jest.mock('../taskReminderSync', () => ({ syncTaskReminders: async () => undefined }));
jest.mock('../noteReminderSync', () => ({ syncNoteReminders: async () => undefined }));
jest.mock('../expoReminderApi', () => ({
  configureForegroundNotifications: () => undefined,
  expoReminderApi: {},
  expoTaskReminderApi: {},
  onReminderTapped: (handler: (identifier: string) => void) => {
    mockTap = handler;
    return () => undefined;
  },
}));
jest.mock('expo-router', () => ({
  router: {
    push: (target: unknown) => mockPush(target),
    navigate: (target: unknown) => mockNavigate(target),
  },
  useRootNavigationState: () => (mockReady ? { key: 'kok' } : undefined),
}));

beforeEach(() => {
  mockReady = true;
  mockPush.mockClear();
  mockNavigate.mockClear();
});

it('tek görev hatırlatması o notu açar; aynı bildirime ikinci dokunuş da çalışır', async () => {
  await render(<ReminderKeeper />);
  await act(async () => mockTap('note-reminder-1798048800000-n-1'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/note/[id]', params: { id: 'n-1' } });
  await act(async () => mockTap('note-reminder-1798048800000-n-1'));
  expect(mockPush).toHaveBeenCalledTimes(2);
});

it('Gelen Kutusu hatırlatması Gelen Kutusu ekranını açar', async () => {
  await render(<ReminderKeeper />);
  await act(async () => mockTap(INBOX_REMINDER_ID));
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/category/[id]' }));
});

it('gezinme hazır değilken gelen dokunuş, hazır olunca bir kez uygulanır', async () => {
  mockReady = false;
  const view = await render(<ReminderKeeper />);
  await act(async () => mockTap('note-reminder-1798048800000-n-1'));
  expect(mockPush).not.toHaveBeenCalled();
  mockReady = true;
  await view.rerender(<ReminderKeeper />);
  expect(mockPush).toHaveBeenCalledTimes(1);
});
