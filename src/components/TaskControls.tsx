import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import { setNoteDueDate, setNoteKind, setTaskCompleted } from '../data/noteRepository';
import { dueLabel, formatDateInput, parseDateInput } from '../domain/dueDate';
import { addDays, localDateKey } from '../domain/localDate';
import { noteErrorMessage, type Note, type NoteKind, type NoteResult } from '../domain/note';
import {
  font,
  MIN_TOUCH,
  type Palette,
  radius,
  spacing,
  useColors,
  useThemedStyles,
} from '../ui/theme';
import { Section } from './Section';

type Feedback = { kind: 'success' | 'error'; message: string };

type Props = {
  note: Note;
  /** Değişiklikten sonra: bilgi mesajı ve yeniden yükleme. */
  onChanged: (feedback: Feedback) => void;
};

/**
 * Not ekranında tür (Not/Görev, BL-03), tamamlanma (BL-04) ve tarih (BL-05). AI'ın önerisi burada
 * elle düzeltilir; kullanıcının seçimi kalıcıdır. Hazır seçenekler, takvimden seçme (sistem tarih
 * seçicisi) ve GG.AA.YYYY yazımı.
 */
export function TaskControls({ note, onChanged }: Props) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const db = useDatabase();
  const busyRef = useRef(false);
  const [dateDraft, setDateDraft] = useState('');
  const [showIosPicker, setShowIosPicker] = useState(false);
  const today = localDateKey(new Date());
  const isTask = note.kind === 'task';
  const done = isTask && note.completedAt !== null;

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
    } catch {
      onChanged({ kind: 'error', message: 'Kaydedilemedi. Tekrar dene.' });
    } finally {
      busyRef.current = false;
    }
  }

  const now = () => new Date().toISOString();

  function chooseKind(kind: NoteKind) {
    if (kind === note.kind) {
      return;
    }
    void apply(
      () => setNoteKind(db, note.id, kind, now()),
      kind === 'task' ? 'Göreve çevrildi.' : 'Nota çevrildi.',
    );
  }

  function chooseDate(dueDate: string | null) {
    if (dueDate === note.dueDate) {
      return;
    }
    void apply(
      () => setNoteDueDate(db, note.id, dueDate, now()),
      dueDate === null ? 'Tarih kaldırıldı.' : `Tarih: ${formatDateInput(dueDate)}`,
    );
  }

  function submitDateDraft() {
    const parsed = parseDateInput(dateDraft);
    if (parsed === null) {
      onChanged({ kind: 'error', message: noteErrorMessage('invalid_date') });
      return;
    }
    setDateDraft('');
    chooseDate(parsed);
  }

  /** Seçicinin başlangıç günü: mevcut tarih ya da bugün (yerel gece yarısı). */
  function pickerValue(): Date {
    const [y, m, d] = (note.dueDate ?? today).split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function handlePicked(event: DateTimePickerEvent, date?: Date) {
    setShowIosPicker(false);
    if (event.type === 'set' && date !== undefined) {
      chooseDate(localDateKey(date));
    }
  }

  function openCalendar() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: pickerValue(), mode: 'date', onChange: handlePicked });
    } else {
      setShowIosPicker((shown) => !shown);
    }
  }

  const presets: { label: string; value: string | null }[] = [
    { label: 'Tarih yok', value: null },
    { label: 'Bugün', value: today },
    { label: 'Yarın', value: addDays(today, 1) },
    { label: 'Gelecek hafta', value: addDays(today, 7) },
  ];
  const current = note.dueDate === null ? null : dueLabel(note.dueDate, today, isTask && !done);

  return (
    <>
      <Section title="Tür">
        <View style={styles.segment}>
          {(['note', 'task'] as const).map((kind) => {
            const selected = note.kind === kind;
            return (
              <Pressable
                key={kind}
                onPress={() => chooseKind(kind)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={({ pressed }) => [
                  styles.segmentItem,
                  selected && styles.segmentSelected,
                  pressed && styles.dimmed,
                ]}
              >
                <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                  {kind === 'note' ? 'Not' : 'Görev'}
                </Text>
              </Pressable>
            );
          })}
        </View>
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
      </Section>

      <Section title="Tarih">
        {current !== null && (
          <Text style={[styles.current, current.overdue && styles.overdue]}>
            {formatDateInput(note.dueDate ?? '')} ·{' '}
            {current.overdue ? `Gecikti (${current.text})` : current.text}
          </Text>
        )}
        <View style={styles.presets}>
          {presets.map((preset) => {
            const selected = preset.value === note.dueDate;
            return (
              <Pressable
                key={preset.label}
                onPress={() => chooseDate(preset.value)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.preset,
                  selected && styles.presetSelected,
                  pressed && styles.dimmed,
                ]}
              >
                <Text style={[styles.presetText, selected && styles.presetTextSelected]}>
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={openCalendar}
          accessibilityRole="button"
          accessibilityHint="Sistem tarih seçicisini açar"
          style={({ pressed }) => [styles.preset, styles.calendarButton, pressed && styles.dimmed]}
        >
          <Ionicons name="calendar-outline" size={18} color={colors.accent} />
          <Text style={styles.presetText}>Takvimden seç</Text>
        </Pressable>
        {showIosPicker && (
          <DateTimePicker
            value={pickerValue()}
            mode="date"
            display="inline"
            locale="tr-TR"
            onChange={handlePicked}
            accentColor={colors.accent}
          />
        )}
        <View style={styles.dateRow}>
          <TextInput
            style={styles.dateInput}
            value={dateDraft}
            onChangeText={setDateDraft}
            placeholder="GG.AA.YYYY"
            placeholderTextColor={colors.placeholder}
            keyboardType="numbers-and-punctuation"
            returnKeyType="done"
            onSubmitEditing={submitDateDraft}
            accessibilityLabel="Tarih yaz"
          />
          <Pressable
            onPress={submitDateDraft}
            disabled={dateDraft.trim().length === 0}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.dateButton,
              dateDraft.trim().length === 0 && styles.dateButtonDisabled,
              pressed && styles.dimmed,
            ]}
          >
            <Text
              style={[
                styles.dateButtonText,
                dateDraft.trim().length === 0 && styles.dateButtonTextDisabled,
              ]}
            >
              Uygula
            </Text>
          </Pressable>
        </View>
      </Section>
    </>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    calendarButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm,
      alignSelf: 'flex-start',
    },
    segment: {
      flexDirection: 'row',
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
      padding: 3,
    },
    segmentItem: {
      flex: 1,
      minHeight: MIN_TOUCH - 4,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm,
    },
    segmentSelected: {
      backgroundColor: colors.segmentSelected,
    },
    segmentText: {
      fontSize: font.body,
      color: colors.textMuted,
    },
    segmentTextSelected: {
      color: colors.text,
      fontWeight: '600',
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
    current: {
      marginBottom: spacing.sm,
      fontSize: font.small,
      fontWeight: '600',
      color: colors.text,
    },
    overdue: {
      color: colors.danger,
    },
    presets: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    preset: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    presetSelected: {
      borderColor: colors.accent,
      backgroundColor: colors.successSoft,
    },
    presetText: {
      fontSize: font.small,
      color: colors.text,
    },
    presetTextSelected: {
      fontWeight: '600',
      color: colors.accent,
    },
    dateRow: {
      marginTop: spacing.md,
      flexDirection: 'row',
      gap: spacing.sm,
    },
    dateInput: {
      flex: 1,
      minHeight: MIN_TOUCH,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      fontSize: font.body,
      color: colors.text,
      backgroundColor: colors.surface,
    },
    dateButton: {
      minHeight: MIN_TOUCH,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    dateButtonDisabled: {
      backgroundColor: colors.accentDisabled,
    },
    dateButtonTextDisabled: {
      color: colors.onAccentDisabled,
    },
    dateButtonText: {
      color: colors.onAccent,
      fontSize: font.small,
      fontWeight: '700',
    },
  });
