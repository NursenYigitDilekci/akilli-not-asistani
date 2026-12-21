import { router } from 'expo-router';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { emitDataChanged } from '../data/dataEvents';
import { useDatabase } from '../data/DatabaseProvider';
import { setTaskCompleted } from '../data/noteRepository';
import { INBOX_CATEGORY_ID } from '../data/schema';
import { dueLabel } from '../domain/dueDate';
import { localDateKey } from '../domain/localDate';
import type { Note } from '../domain/note';
import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';
import { CategoryChip } from './CategoryChip';
import { EmptyState } from './Section';

type Props = {
  notes: readonly Note[];
  emptyMessage: string;
  /** Ana ekranlardaki karışık listede notun kategorisini renkli etiketle göster. */
  showCategory?: boolean;
  /** Bir görev tamamlandıktan/yeniden açıldıktan sonra listeyi yenilemek için. */
  onChanged?: () => void;
  /**
   * Sade satır görünümü (ADR-026): tek zemin üzerinde ince çizgiyle ayrılmış satırlar, metin en çok
   * 2 satır. Sekme ekranlarında kullanılır; tam metin not ekranında görünür.
   */
  compact?: boolean;
};

/**
 * Not kartları; bir nota dokununca düzenleme ekranı açılır. Görevlerde onay kutusu (BL-04),
 * tarihli notlarda tarih etiketi (BL-05) görünür.
 */
export function NoteList({
  notes,
  emptyMessage,
  showCategory = false,
  onChanged,
  compact = false,
}: Props) {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const busyRef = useRef(false);
  const today = localDateKey(new Date());

  if (notes.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  async function toggle(note: Note) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    try {
      await setTaskCompleted(db, note.id, note.completedAt === null, new Date().toISOString());
    } catch {
      // Değişmezse kutu eski haliyle kalır; veri kaybı yok.
    } finally {
      busyRef.current = false;
    }
    onChanged?.();
    // Sekme rozeti gibi başka ekranlardaki sayılar da güncellensin.
    emitDataChanged();
  }

  return (
    <View style={compact ? styles.compactList : styles.list}>
      {notes.map((note, index) => {
        const isTask = note.kind === 'task';
        const done = isTask && note.completedAt !== null;
        const due =
          note.dueDate === null ? null : dueLabel(note.dueDate, today, isTask && !done);
        // AI önerisi yalnız Gelen Kutusu'ndaki notta anlamlı (BL-07).
        const suggestion =
          note.categoryId === INBOX_CATEGORY_ID ? note.suggestedCategory : null;
        return (
          <View
            key={note.id}
            style={
              compact ? [styles.compactRow, index > 0 && styles.compactDivider] : styles.card
            }
          >
            {isTask && (
              <Pressable
                onPress={() => void toggle(note)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                accessibilityLabel={done ? 'Tamamlandı; yeniden aç' : 'Tamamlandı olarak işaretle'}
                hitSlop={6}
                style={[styles.checkHit, compact && styles.compactCheckHit]}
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
              {(showCategory || due !== null || suggestion !== null) && (
                <View style={[styles.meta, compact && styles.compactMeta]}>
                  {showCategory && (
                    <CategoryChip
                      categoryId={note.categoryId}
                      name={note.categoryName}
                      isInbox={note.categoryId === INBOX_CATEGORY_ID}
                      size="sm"
                    />
                  )}
                  {due !== null && (
                    <Text style={[styles.due, due.overdue && styles.dueOverdue]}>
                      {due.overdue ? `Gecikti · ${due.text}` : due.text}
                    </Text>
                  )}
                  {suggestion !== null && (
                    <Text style={styles.suggestion}>Öneri: {suggestion}</Text>
                  )}
                </View>
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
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
