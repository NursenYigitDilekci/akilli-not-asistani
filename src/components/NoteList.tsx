import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { emitDataChanged } from '../data/dataEvents';
import { useDatabase } from '../data/DatabaseProvider';
import { setTaskCompleted } from '../data/noteRepository';
import { INBOX_CATEGORY_ID } from '../data/schema';
import { dueLabel } from '../domain/dueDate';
import { localDateKey } from '../domain/localDate';
import type { Note } from '../domain/note';
import { reminderLabel, toReminderAt } from '../domain/noteReminder';
import { tapFeedback } from '../ui/haptics';
import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';
import { CategoryChip } from './CategoryChip';
import { EmptyState } from './Section';
import { useUndo } from './UndoBar';

/** Kutu işaretlendikten sonra satırın listede kaldığı süre; dokunuşun sonucu görülsün. */
const DONE_VISIBLE_MS = 250;
const FADE_MS = 200;

type Props = {
  notes: readonly Note[];
  emptyMessage: string;
  /** Ana ekranlardaki karışık listede notun kategorisini renkli etiketle göster. */
  showCategory?: boolean;
  /** Bir görev tamamlandıktan/yeniden açıldıktan sonra listeyi yenilemek için. */
  onChanged?: () => void | Promise<void>;
  /** Tamamlanan görev bu listeden çıkıyorsa satır solarak kaybolur (Yapılacaklar). */
  removesCompleted?: boolean;
  /** Liste başlığı zaten «Gecikti» diyorsa satırda yinelenmez; tarih kırmızı kalır. */
  overdueInHeading?: boolean;
  /**
   * Sade satır görünümü (ADR-026): tek zemin üzerinde ince çizgiyle ayrılmış satırlar, metin en çok
   * 2 satır. Sekme ekranlarında kullanılır; tam metin not ekranında görünür.
   */
  compact?: boolean;
};

/**
 * Not kartları; bir nota dokununca düzenleme ekranı açılır. Görevlerde onay kutusu (BL-04),
 * tarihli notlarda tarih etiketi (BL-05) görünür. Tamamlama «Geri al» ile geri alınır (ADR-027).
 */
export function NoteList({ notes, emptyMessage, compact = false, ...rowProps }: Props) {
  const styles = useThemedStyles(makeStyles);
  const today = localDateKey(new Date());

  if (notes.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }
  return (
    <View style={compact ? styles.compactList : styles.list}>
      {notes.map((note, index) => (
        <NoteRow
          key={note.id}
          note={note}
          index={index}
          today={today}
          compact={compact}
          {...rowProps}
        />
      ))}
    </View>
  );
}

type RowProps = Omit<Props, 'notes' | 'emptyMessage'> & {
  note: Note;
  index: number;
  today: string;
};

function NoteRow({
  note,
  index,
  today,
  compact = false,
  showCategory = false,
  removesCompleted = false,
  overdueInHeading = false,
  onChanged,
}: RowProps) {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const { showUndo } = useUndo();
  const busyRef = useRef(false);
  // Dokunuş anında görünen durum; liste yenilenince kayıtlı durum geçerli olur.
  const [optimisticDone, setOptimisticDone] = useState<boolean | null>(null);
  const [opacity] = useState(() => new Animated.Value(1));

  async function undo() {
    try {
      await setTaskCompleted(db, note.id, false, new Date().toISOString());
    } catch {
      // Geri alınamazsa görev tamamlanmış kalır; Notlar'dan yeniden açılabilir.
    }
    emitDataChanged();
  }

  async function toggle() {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    const complete = note.completedAt === null;
    setOptimisticDone(complete);
    tapFeedback('light');
    try {
      const result = await setTaskCompleted(db, note.id, complete, new Date().toISOString());
      if (complete && result.ok) {
        showUndo({ message: 'Görev tamamlandı', onUndo: () => void undo() });
        if (removesCompleted) {
          await wait(DONE_VISIBLE_MS);
          Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start();
          await wait(FADE_MS);
        }
      }
    } catch {
      // Değişmezse kutu eski haliyle kalır; veri kaybı yok.
    }
    await onChanged?.();
    // Sekme rozeti gibi başka ekranlardaki sayılar da güncellensin.
    emitDataChanged();
    setOptimisticDone(null);
    opacity.setValue(1);
    busyRef.current = false;
  }

  const isTask = note.kind === 'task';
  const done = isTask && (optimisticDone ?? note.completedAt !== null);
  const due =
    note.dueDate === null ? null : dueLabel(note.dueDate, today, isTask && !done);
  // Yalnız henüz gelmemiş hatırlatma gösterilir (BL-21).
  const reminder =
    isTask && !done && note.remindAt !== null && note.remindAt > toReminderAt(new Date())
      ? reminderLabel(note.remindAt, today)
      : null;
  // AI önerisi yalnız Gelen Kutusu'ndaki notta anlamlı (BL-07).
  const suggestion =
    note.categoryId === INBOX_CATEGORY_ID ? note.suggestedCategory : null;
  return (
    <Animated.View
      style={[
        compact ? [styles.compactRow, index > 0 && styles.compactDivider] : styles.card,
        { opacity },
      ]}
    >
      {isTask && (
        <Pressable
          onPress={() => void toggle()}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={done ? 'Tamamlandı; yeniden aç' : 'Tamamlandı olarak işaretle'}
          hitSlop={6}
          style={({ pressed }) => [
            styles.checkHit,
            compact && styles.compactCheckHit,
            pressed && styles.dimmed,
          ]}
        >
          <View style={[styles.check, done && styles.checkDone]}>
            {done && <Text style={styles.checkMark}>✓</Text>}
          </View>
        </Pressable>
      )}
      <Pressable
        onPress={() => router.push({ pathname: '/note/[id]', params: { id: note.id } })}
        accessibilityRole="button"
        accessibilityHint="Notu açar"
        style={({ pressed }) => [
          styles.body,
          compact && styles.compactBody,
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.text, done && styles.textDone]} numberOfLines={compact ? 2 : 3}>
          {note.text}
        </Text>
        {(showCategory || due !== null || reminder !== null || suggestion !== null) && (
          <View style={[styles.meta, compact && styles.compactMeta]}>
            {showCategory && (
              <CategoryChip
                colorIndex={note.categoryColorIndex}
                name={note.categoryName}
                isInbox={note.categoryId === INBOX_CATEGORY_ID}
                size="sm"
              />
            )}
            {due !== null && (
              <Text style={[styles.due, due.overdue && styles.dueOverdue]}>
                {due.overdue && !overdueInHeading ? `Gecikti · ${due.text}` : due.text}
              </Text>
            )}
            {reminder !== null && <Text style={styles.due}>Hatırlatma: {reminder}</Text>}
            {suggestion !== null && (
              <Text style={styles.suggestion}>Öneri: {suggestion}</Text>
            )}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    list: {
      gap: spacing.sm,
    },
    compactList: {
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    compactRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    compactDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    compactBody: {
      paddingVertical: spacing.md - 2,
    },
    compactCheckHit: {
      paddingTop: spacing.md - 3,
    },
    compactMeta: {
      marginTop: spacing.xs,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    checkHit: {
      width: MIN_TOUCH,
      minHeight: MIN_TOUCH,
      alignItems: 'center',
      paddingTop: spacing.md + 2,
      paddingLeft: spacing.sm,
    },
    check: {
      width: 22,
      height: 22,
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
      fontSize: 14,
      fontWeight: '700',
      lineHeight: 16,
    },
    body: {
      flex: 1,
      padding: spacing.md + 2,
    },
    pressed: {
      backgroundColor: colors.surfaceMuted,
    },
    text: {
      fontSize: font.body - 1,
      color: colors.text,
      lineHeight: 21,
    },
    textDone: {
      color: colors.textMuted,
      textDecorationLine: 'line-through',
    },
    meta: {
      marginTop: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    due: {
      fontSize: font.caption,
      fontWeight: '600',
      color: colors.textMuted,
    },
    dueOverdue: {
      color: colors.danger,
    },
    suggestion: {
      fontSize: font.caption,
      color: colors.success,
    },
  });
