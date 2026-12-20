import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import { INBOX_CATEGORY_ID } from '../data/schema';
import {
  configureForegroundNotifications,
  expoReminderApi,
  onReminderTapped,
} from './expoReminderApi';
import { syncInboxReminder } from './inboxReminderSync';

configureForegroundNotifications();

/**
 * Gelen Kutusu hatırlatmasını güncel tutar (BL-06): açılışta ve uygulama arka plana geçerken
 * yeniden hesaplanır. Bildirime dokununca Gelen Kutusu açılır. Görünür bir şey çizmez.
 */
export function ReminderKeeper() {
  const db = useDatabase();

  useEffect(() => {
    const sync = () => {
      // Bildirim kurulamazsa not alma etkilenmez; sessizce geçilir.
      syncInboxReminder(db, expoReminderApi).catch(() => undefined);
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        sync();
      }
    });
    const stopTap = onReminderTapped(() => {
      router.push({ pathname: '/category/[id]', params: { id: INBOX_CATEGORY_ID } });
    });
    return () => {
      subscription.remove();
      stopTap();
    };
  }, [db]);

  return null;
}
