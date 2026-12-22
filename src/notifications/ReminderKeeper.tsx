import { router, useRootNavigationState } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { subscribeDataChanged } from '../data/dataEvents';
import { useDatabase } from '../data/DatabaseProvider';
import { INBOX_CATEGORY_ID } from '../data/schema';
import {
  configureForegroundNotifications,
  expoReminderApi,
  expoTaskReminderApi,
  onReminderTapped,
} from './expoReminderApi';
import { INBOX_REMINDER_ID, syncInboxReminder } from './inboxReminderSync';
import { syncNoteReminders } from './noteReminderSync';
import { syncTaskReminders } from './taskReminderSync';
import { noteIdFromReminder } from '../domain/noteReminder';
import { TASK_REMINDER_PREFIX } from '../domain/taskReminder';

configureForegroundNotifications();

/**
 * Gelen Kutusu (BL-06), görev tarihi ve tek görev (BL-21) hatırlatmalarını güncel tutar: açılışta
 * ve uygulama arka plana geçerken yeniden hesaplanır; tek görev hatırlatmaları veri değişince de.
 * Bildirime dokununca ilgili ekran açılır (uygulama bildirimle açıldıysa da). Görünür bir şey çizmez.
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
    const noteId = noteIdFromReminder(tapped.identifier);
    if (noteId !== null) {
      router.push({ pathname: '/note/[id]', params: { id: noteId } });
    } else if (tapped.identifier === INBOX_REMINDER_ID) {
      router.push({ pathname: '/category/[id]', params: { id: INBOX_CATEGORY_ID } });
    } else if (tapped.identifier.startsWith(TASK_REMINDER_PREFIX)) {
      router.navigate('/yapilacaklar'); // Görevler Yapılacaklar sekmesinde (ADR-026).
    }
  }, [navigationReady, tapped]);

  useEffect(() => {
    const syncNotes = () => {
      syncNoteReminders(db, expoTaskReminderApi).catch(() => undefined);
    };
    const sync = () => {
      // Bildirim kurulamazsa not alma etkilenmez; sessizce geçilir.
      syncInboxReminder(db, expoReminderApi).catch(() => undefined);
      syncTaskReminders(db, expoTaskReminderApi).catch(() => undefined);
      syncNotes();
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        sync();
      }
    });
    const stopData = subscribeDataChanged(syncNotes);
    const stopTap = onReminderTapped((identifier) => {
      setTapped((previous) => ({ identifier, seq: (previous?.seq ?? 0) + 1 }));
    });
    return () => {
      subscription.remove();
      stopData();
      stopTap();
    };
  }, [db]);

  return null;
}
