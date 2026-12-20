import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { ReminderTrigger } from '../domain/inboxReminder';
import { INBOX_REMINDER_ID, type ReminderNotificationsApi } from './inboxReminderSync';

/** Android bildirim kanalı (Android 8+ zorunlu; 13+ izin penceresi için önce kanal gerekir). */
const CHANNEL_ID = 'inbox-reminder';

async function ensureChannel(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Gelen Kutusu hatırlatması',
      // Paket bu enum'u `export *` ile yeniden dışa verir; eslint-plugin-import bunu çözemiyor.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
}

function toTrigger(trigger: ReminderTrigger): Notifications.NotificationTriggerInput {
  return trigger.type === 'daily'
    ? {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: trigger.hour,
        minute: trigger.minute,
        channelId: CHANNEL_ID,
      }
    : {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: trigger.weekday,
        hour: trigger.hour,
        minute: trigger.minute,
        channelId: CHANNEL_ID,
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
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content,
      trigger: toTrigger(trigger),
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
