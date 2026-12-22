import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ResurfacedNote } from '../data/noteRepository';
import { INBOX_CATEGORY_ID } from '../data/schema';
import { ageLabel } from '../domain/resurface';
import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';
import { CategoryChip } from './CategoryChip';

type Props = {
  item: ResurfacedNote;
  onHideToday: () => void;
};

/** «Hatırlıyor musun?» kartı (BL-18): dokununca not açılır; «Bugün gizle» yarına kadar saklar. */
export function ResurfaceCard({ item, onHideToday }: Props) {
  const styles = useThemedStyles(makeStyles);
  const { note, ageDays } = item;

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Hatırlıyor musun? · {ageLabel(ageDays)}</Text>
      <Pressable
        onPress={() => router.push({ pathname: '/note/[id]', params: { id: note.id } })}
        accessibilityRole="button"
        accessibilityHint="Notu açar"
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Text style={styles.text} numberOfLines={4}>
          {note.text}
        </Text>
      </Pressable>
      <View style={styles.footer}>
        <CategoryChip
          colorIndex={note.categoryColorIndex}
          name={note.categoryName}
          isInbox={note.categoryId === INBOX_CATEGORY_ID}
          size="sm"
        />
        <Pressable
          onPress={onHideToday}
          accessibilityRole="button"
          accessibilityHint="Bu kartı yarına kadar gizler"
          style={({ pressed }) => [styles.hide, pressed && styles.dimmed]}
          hitSlop={8}
        >
          <Text style={styles.hideText}>Bugün gizle</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    card: {
      marginTop: spacing.xl,
      padding: spacing.lg,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderLeftWidth: 4,
      borderLeftColor: colors.accent,
    },
    label: {
      fontSize: font.caption,
      fontWeight: '600',
      color: colors.accent,
    },
    text: {
      marginTop: spacing.sm,
      fontSize: font.body,
      lineHeight: 22,
      color: colors.text,
    },
    pressed: {
      opacity: 0.6,
    },
    footer: {
      marginTop: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    hide: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingLeft: spacing.md,
    },
    hideText: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.textMuted,
    },
  });
