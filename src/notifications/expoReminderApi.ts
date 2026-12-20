import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { ReminderTrigger } from '../domain/inboxReminder';
import { INBOX_REMINDER_ID, type ReminderNotificationsApi } from './inboxReminderSync';

/** Android bildirim kanalı (Android 8+). */
const CHANNEL_ID = 'inbox-reminder';

/**
 * Kanalı oluşturmayı dener; kanal kimliğini ya da `undefined` döner. Expo Go'nun Android sürümünde
 * kanal oluşturma yerel tarafta hata verebiliyor (20.12.2026 emülatörde görüldü); o zaman bildirim
 * Expo'nun varsayılan kanalıyla kurulur. iOS'ta kanal yoktur.
 */
async function ensureChannel(): Promise<string | undefined> {
  if (Platform.OS !== 'android') {
    return undefined;
  }
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Gelen Kutusu hatırlatması',
      // Paket bu enum'u `export *` ile yeniden dışa verir; eslint-plugin-import bunu çözemiyor.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    return CHANNEL_ID;
  } catch {
    return undefined;
  }
}

function toTrigger(
  trigger: ReminderTrigger,
  channelId: string | undefined,
): Notifications.NotificationTriggerInput {
  return trigger.type === 'daily'
    ? {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: trigger.hour,
        minute: trigger.minute,
        ...(channelId === undefined ? {} : { channelId }),
      }
    : {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: trigger.weekday,
        hour: trigger.hour,
        minute: trigger.minute,
        ...(channelId === undefined ? {} : { channelId }),
      };
}

/**
 * Yerel bildirim adaptörü (BL-06). Uzak (push) bildirim kullanılmaz; Expo Go'da yerel bildirim
 * çalışır. Sunucuya veri gitmez.
 */
export const expoReminderApi: ReminderNotificationsApi = {
  async isPermitted() {
    const { granted } = await Notifications.getPermissionsAsync();
    return granted;
  },
  async cancel(id) {
    await Notifications.cancelScheduledNotificationAsync(id);
  },
  async schedule(id, content, trigger) {
    const channelId = await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content,
      trigger: toTrigger(trigger, channelId),
    });
  },
};

/** Kullanıcı hatırlatmayı açarken izin ister. Daha önce reddedildiyse pencere çıkmaz: `false`. */
export async function requestReminderPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }
  if (!current.canAskAgain) {
    return false;
  }
  const { granted } = await Notifications.requestPermissionsAsync();
  return granted;
}

/** Uygulama açıkken gelen hatırlatma da görünsün. Kök düzende bir kez çağrılır. */
export function configureForegroundNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Bildirime dokununca çağrılır; dinlemeyi bırakan fonksiyonu döner. */
export function onReminderTapped(handler: () => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    if (response.notification.request.identifier === INBOX_REMINDER_ID) {
      handler();
    }
  });
  return () => subscription.remove();
}
