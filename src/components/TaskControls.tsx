import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { emitDataChanged } from '../data/dataEvents';
import { useDatabase } from '../data/DatabaseProvider';
import {
  setNoteDueDate,
  setNoteKind,
  setNoteReminder,
  setTaskCompleted,
} from '../data/noteRepository';
import { dueLabel, formatDateInput } from '../domain/dueDate';
import { addDays, localDateKey } from '../domain/localDate';
import { noteErrorMessage, type Note, type NoteKind, type NoteResult } from '../domain/note';
import {
  reminderDate,
  reminderLabel,
  reminderPresets,
  toReminderAt,
} from '../domain/noteReminder';
import {
  expoTaskReminderApi,
  remindersMayBeLate,
  requestExactReminders,
  requestReminderPermission,
} from '../notifications/expoReminderApi';
import { syncNoteReminders } from '../notifications/noteReminderSync';
import {
  font,
  MIN_TOUCH,
  type Palette,
  spacing,
  useColors,
  useColorSchemeName,
  useThemedStyles,
} from '../ui/theme';
import { BottomSheet, SheetButton, SheetOption } from './BottomSheet';
import { LinkRow } from './LinkRow';

type Feedback = { kind: 'success' | 'error'; message: string };

type Props = {
  note: Note;
  /** Değişiklikten sonra: bilgi mesajı ve yeniden yükleme. */
  onChanged: (feedback: Feedback) => void;
};

type OpenSheet = 'kind' | 'date' | 'reminder' | null;

/**
 * Not ekranında tamamlanma (BL-04) ile tür (BL-03), tarih (BL-05) ve hatırlatma (BL-21) satırları.
 * Her satır alttan bir panel açar (BL-24, ADR-029). AI'ın önerisi burada elle düzeltilir;
 * kullanıcının seçimi kalıcıdır. Hatırlatma yalnız görevlerde vardır.
 */
export function TaskControls({ note, onChanged }: Props) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const scheme = useColorSchemeName();
  const db = useDatabase();
  const busyRef = useRef(false);
  const [sheet, setSheet] = useState<OpenSheet>(null);
  // iOS: hatırlatma çarkındaki, henüz kaydedilmemiş zaman.
  const [reminderDraft, setReminderDraft] = useState<Date | null>(null);
  // Android: kesin alarm izni yoksa bildirim gecikebilir; panelde söylenir.
  const [mayBeLate, setMayBeLate] = useState(false);
  const today = localDateKey(new Date());
  const isTask = note.kind === 'task';
  const done = isTask && note.completedAt !== null;

  function open(next: OpenSheet) {
    Keyboard.dismiss();
    setSheet(next);
    if (next === 'reminder') {
      void remindersMayBeLate().then(setMayBeLate);
    }
  }

  function close() {
    setSheet(null);
    setReminderDraft(null);
  }

  async function apply(task: () => Promise<NoteResult>, success: string) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    try {
      const result = await task();
      onChanged(
        result.ok
          ? { kind: 'success', message: success }
          : { kind: 'error', message: noteErrorMessage(result.error) },
      );
      if (result.ok) {
        // Sekme rozeti, listeler ve kurulu hatırlatmalar da güncellensin.
        emitDataChanged();
      }
    } catch {
      onChanged({ kind: 'error', message: 'Kaydedilemedi. Tekrar dene.' });
    } finally {
      busyRef.current = false;
    }
  }

  const now = () => new Date().toISOString();

  function chooseKind(kind: NoteKind) {
    close();
    if (kind !== note.kind) {
      void apply(
        () => setNoteKind(db, note.id, kind, now()),
        kind === 'task' ? 'Göreve çevrildi.' : 'Nota çevrildi.',
      );
    }
  }

  function chooseDate(dueDate: string | null) {
    close();
    if (dueDate !== note.dueDate) {
      void apply(
        () => setNoteDueDate(db, note.id, dueDate, now()),
        dueDate === null ? 'Tarih kaldırıldı.' : `Tarih: ${formatDateInput(dueDate)}`,
      );
    }
  }

  function chooseReminder(remindAt: string | null) {
    close();
    if (remindAt === null) {
      void apply(() => setNoteReminder(db, note.id, null, new Date()), 'Hatırlatma kaldırıldı.');
      return;
    }
    void requestReminderPermission().then(
      (granted) => {
        if (!granted) {
          onChanged({
            kind: 'error',
            message:
              'Bildirim izni yok. Hatırlatma için telefon ayarlarından bu uygulamaya bildirim izni ver.',
          });
          return;
        }
        void apply(
          () => setNoteReminder(db, note.id, remindAt, new Date()),
          `Hatırlatma: ${reminderLabel(remindAt, today)}`,
        );
      },
      () => onChanged({ kind: 'error', message: 'Hatırlatma kurulamadı. Tekrar dene.' }),
    );
  }

  function allowExactReminders() {
    close();
    void (async () => {
      try {
        if (await requestExactReminders()) {
          await syncNoteReminders(db, expoTaskReminderApi, undefined, true);
          onChanged({ kind: 'success', message: 'Hatırlatmalar artık tam saatinde gelir.' });
        }
      } catch {
        onChanged({ kind: 'error', message: 'Telefon ayarı açılamadı.' });
      }
    })();
  }

  /** Seçicinin başlangıç günü: mevcut tarih ya da bugün (yerel gece yarısı). */
  function dateValue(): Date {
    const [y, m, d] = (note.dueDate ?? today).split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function openAndroidCalendar() {
    close();
    DateTimePickerAndroid.open({
      value: dateValue(),
      mode: 'date',
      onValueChange: (_event, date) => chooseDate(localDateKey(date)),
    });
  }

  /** Mevcut hatırlatma, yoksa görev günü ya da yarın 09:00; geçmişte kalan önerilmez. */
  function reminderValue(): Date {
    const candidates = [
      ...(note.remindAt === null ? [] : [note.remindAt]),
      ...(note.dueDate === null ? [] : [`${note.dueDate}T09:00`]),
    ].map(reminderDate);
    const future = candidates.find((date) => date.getTime() > Date.now());
    return future ?? reminderDate(`${addDays(today, 1)}T09:00`);
  }

  function pickReminder() {
    const value = reminderValue();
    if (Platform.OS !== 'android') {
      setReminderDraft(value);
      return;
    }
    // Android'de gün ve saat ayrı sistem pencereleridir.
    close();
    DateTimePickerAndroid.open({
      value,
      mode: 'date',
      minimumDate: new Date(),
      onValueChange: (_event, day) => {
        const start = new Date(day);
        start.setHours(value.getHours(), value.getMinutes(), 0, 0);
        DateTimePickerAndroid.open({
          value: start,
          mode: 'time',
          is24Hour: true,
          onValueChange: (_timeEvent, time) => {
            start.setHours(time.getHours(), time.getMinutes(), 0, 0);
            chooseReminder(toReminderAt(start));
          },
        });
      },
    });
  }

  const datePresets: { label: string; value: string | null }[] = [
    { label: 'Tarih yok', value: null },
    { label: 'Bugün', value: today },
    { label: 'Yarın', value: addDays(today, 1) },
    { label: 'Gelecek hafta', value: addDays(today, 7) },
  ];
  const due = note.dueDate === null ? null : dueLabel(note.dueDate, today, isTask && !done);
  const dueText =
    note.dueDate === null || due === null
      ? 'Yok'
      : `${formatDateInput(note.dueDate)} · ${due.overdue ? `Gecikti (${due.text})` : due.text}`;
  // Saklanan biçim sıralanabilir; metin karşılaştırması zaman karşılaştırmasıdır.
  const reminderPassed = note.remindAt !== null && note.remindAt <= toReminderAt(new Date());
  const reminderText =
    note.remindAt === null
      ? 'Yok'
      : `${reminderLabel(note.remindAt, today)}${reminderPassed ? ' · zamanı geçti' : ''}`;

  return (
    <>
      {isTask && (
        <Pressable
          onPress={() =>
            void apply(
              () => setTaskCompleted(db, note.id, !done, now()),
              done ? 'Görev yeniden açıldı.' : 'Görev tamamlandı ✓',
            )
          }
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          style={({ pressed }) => [styles.doneRow, pressed && styles.dimmed]}
        >
          <View style={[styles.check, done && styles.checkDone]}>
            {done && <Text style={styles.checkMark}>✓</Text>}
          </View>
          <Text style={styles.doneText}>Tamamlandı</Text>
        </Pressable>
      )}

      <LinkRow title="Tür" value={isTask ? 'Görev' : 'Not'} onPress={() => open('kind')} />
      <LinkRow
        title="Tarih"
        value={dueText}
        danger={due?.overdue === true}
        onPress={() => open('date')}
      />
      {isTask && (
        <LinkRow title="Hatırlatma" value={reminderText} onPress={() => open('reminder')} />
      )}

      <BottomSheet visible={sheet === 'kind'} title="Tür" onClose={close}>
        <SheetOption label="Not" selected={!isTask} onPress={() => chooseKind('note')} />
        <SheetOption label="Görev" selected={isTask} onPress={() => chooseKind('task')} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'date'} title="Tarih" onClose={close}>
        {datePresets.map((preset) => (
          <SheetOption
            key={preset.label}
            label={preset.label}
            selected={preset.value === note.dueDate}
            onPress={() => chooseDate(preset.value)}
          />
        ))}
        {Platform.OS === 'android' ? (
          <SheetOption label="Takvimden seç" onPress={openAndroidCalendar} />
        ) : (
          <DateTimePicker
            value={dateValue()}
            mode="date"
            display="inline"
            locale="tr-TR"
            themeVariant={scheme}
            accentColor={colors.accent}
            onValueChange={(_event, date) => chooseDate(localDateKey(date))}
          />
        )}
      </BottomSheet>

      <BottomSheet visible={sheet === 'reminder'} title="Hatırlatma" onClose={close}>
        {reminderDraft === null ? (
          <>
            <Text style={styles.hint}>
              {mayBeLate
                ? 'Telefonun izin vermediği için bildirim bir saate kadar gecikebilir. Bildirimde görev metni yazmaz.'
                : 'Seçtiğin saatte bildirim gelir. Bildirimde görev metni yazmaz.'}
            </Text>
            {reminderPresets(new Date(), note.dueDate).map((preset) => (
              <SheetOption
                key={preset.label}
                label={preset.label}
                selected={preset.remindAt === note.remindAt}
                onPress={() => chooseReminder(preset.remindAt)}
              />
            ))}
            <SheetOption label="Gün ve saat seç" onPress={pickReminder} />
            {mayBeLate && (
              <SheetOption label="Tam saatinde gelmesine izin ver" onPress={allowExactReminders} />
            )}
            {note.remindAt !== null && (
              <SheetOption
                label="Hatırlatmayı kaldır"
                danger
                onPress={() => chooseReminder(null)}
              />
            )}
          </>
        ) : (
          <>
            <DateTimePicker
              value={reminderDraft}
              mode="datetime"
              display="spinner"
              locale="tr-TR"
              themeVariant={scheme}
              minimumDate={new Date()}
              onValueChange={(_event, date) => setReminderDraft(date)}
            />
            <SheetButton
              label="Hatırlatmayı kur"
              onPress={() => chooseReminder(toReminderAt(reminderDraft))}
            />
          </>
        )}
      </BottomSheet>
    </>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    doneRow: {
      marginTop: spacing.md,
      minHeight: MIN_TOUCH,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    check: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkDone: {
      backgroundColor: colors.accent,
    },
    checkMark: {
      color: colors.onAccent,
      fontSize: 15,
      fontWeight: '700',
      lineHeight: 17,
    },
    doneText: {
      fontSize: font.body,
      color: colors.text,
    },
    hint: {
      marginBottom: spacing.sm,
      fontSize: font.caption,
      lineHeight: 18,
      color: colors.textMuted,
    },
  });
