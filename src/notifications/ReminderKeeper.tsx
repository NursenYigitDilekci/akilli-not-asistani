import { router, useRootNavigationState } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import { INBOX_CATEGORY_ID } from '../data/schema';
import {
  configureForegroundNotifications,
  expoReminderApi,
  expoTaskReminderApi,
  onReminderTapped,
} from './expoReminderApi';
import { INBOX_REMINDER_ID, syncInboxReminder } from './inboxReminderSync';
import { syncTaskReminders } from './taskReminderSync';
import { TASK_REMINDER_PREFIX } from '../domain/taskReminder';

configureForegroundNotifications();

/**
 * Gelen Kutusu (BL-06) ve görev tarihi hatırlatmalarını güncel tutar: açılışta ve uygulama arka
 * plana geçerken yeniden hesaplanır. Bildirime dokununca ilgili ekran açılır (uygulama bildirimle
 * açıldıysa da). Görünür bir şey çizmez.
 */
export function ReminderKeeper() {
  const db = useDatabase();
  // Dokunulan bildirim; gezinme, kök gezgin hazır olunca yapılır (soğuk açılışta da).
  const [tapped, setTapped] = useState<{ identifier: string; seq: number } | null>(null);
  const handledSeq = useRef(0);
  const navigationReady = useRootNavigationState()?.key !== undefined;

  useEffect(() => {
    if (!navigationReady || tapped === null || tapped.seq === handledSeq.current) {
      return;
    }
    handledSeq.current = tapped.seq;
    if (tapped.identifier === INBOX_REMINDER_ID) {
      router.push({ pathname: '/category/[id]', params: { id: INBOX_CATEGORY_ID } });
    } else if (tapped.identifier.startsWith(TASK_REMINDER_PREFIX)) {
      router.navigate('/yapilacaklar'); // Görevler Yapılacaklar sekmesinde (ADR-026).
    }
  }, [navigationReady, tapped]);

  useEffect(() => {
    const sync = () => {
      // Bildirim kurulamazsa not alma etkilenmez; sessizce geçilir.
      syncInboxReminder(db, expoReminderApi).catch(() => undefined);
      syncTaskReminders(db, expoTaskReminderApi).catch(() => undefined);
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        sync();
      }
    });
    const stopTap = onReminderTapped((identifier) => {
      setTapped((previous) => ({ identifier, seq: (previous?.seq ?? 0) + 1 }));
    });
    return () => {
      subscription.remove();
      stopTap();
    };
  }, [db]);

  return null;
}
