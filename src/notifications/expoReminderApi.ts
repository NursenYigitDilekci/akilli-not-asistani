import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { ReminderTrigger } from '../domain/inboxReminder';
import { type ReminderNotificationsApi } from './inboxReminderSync';
import type { TaskReminderApi } from './taskReminderSync';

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
      name: 'Hatırlatmalar',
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

/**
 * Android 12+ kesin saatli alarm için ayrı bir telefon izni ister; yoksa sistem bildirimi bir saate
 * kadar geciktirebilir. iOS'ta böyle bir izin yoktur.
 */
export async function remindersMayBeLate(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    return !(await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** «Alarmlar ve hatırlatıcılar» telefon ayarını açar; kullanıcı dönünce sonucu verir. */
export async function requestExactReminders(): Promise<boolean> {
  return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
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

/** Görev hatırlatması adaptörü: belirli gün ve saatte tek seferlik yerel bildirim. */
export const expoTaskReminderApi: TaskReminderApi = {
  isPermitted: expoReminderApi.isPermitted,
  async listScheduledIds() {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    return all.map((item) => item.identifier);
  },
  async cancel(id) {
    await Notifications.cancelScheduledNotificationAsync(id);
  },
  async scheduleAt(id, content, at) {
    const channelId = await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        ...(channelId === undefined ? {} : { channelId }),
      },
    });
  },
};

/**
 * Bildirime dokununca bildirimin kimliğiyle çağrılır; dinlemeyi bırakan fonksiyonu döner.
 * Uygulama bildirimle soğuk açıldıysa o dokunuş da bir kez iletilir.
 */
export function onReminderTapped(handler: (identifier: string) => void): () => void {
  let active = true;
  void Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      if (active && response !== null) {
        handler(response.notification.request.identifier);
        return Notifications.clearLastNotificationResponseAsync();
      }
    })
    .catch(() => undefined);
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    handler(response.notification.request.identifier);
  });
  return () => {
    active = false;
    subscription.remove();
  };
}
