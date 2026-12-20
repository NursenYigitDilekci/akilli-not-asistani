import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { INBOX_CATEGORY_ID } from '../data/schema';
import type { Note } from '../domain/note';
import {
  font,
  type Palette,
  radius,
  spacing,
  useThemedStyles,
} from '../ui/theme';
import { CategoryChip } from './CategoryChip';
import { EmptyState } from './Section';

type Props = {
  notes: readonly Note[];
  emptyMessage: string;
  /** Ana ekrandaki karışık listede notun kategorisini renkli etiketle göster. */
  showCategory?: boolean;
};

/** Not kartları; bir nota dokununca düzenleme ekranı açılır. */
export function NoteList({ notes, emptyMessage, showCategory = false }: Props) {
  const styles = useThemedStyles(makeStyles);
  if (notes.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  return (
    <View style={styles.list}>
      {notes.map((note) => (
        <Pressable
          key={note.id}
          onPress={() => router.push({ pathname: '/note/[id]', params: { id: note.id } })}
          accessibilityRole="button"
          accessibilityHint="Notu açar"
          style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        >
          <Text style={styles.text} numberOfLines={3}>
            {note.text}
          </Text>
          {showCategory && (
            <View style={styles.chip}>
              <CategoryChip
                categoryId={note.categoryId}
                name={note.categoryName}
                isInbox={note.categoryId === INBOX_CATEGORY_ID}
                size="sm"
              />
            </View>
          )}
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  list: {
    gap: spacing.sm,
  },
  card: {
    padding: spacing.md + 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  text: {
    fontSize: font.body - 1,
    color: colors.text,
    lineHeight: 21,
  },
  chip: {
    marginTop: spacing.sm,
  },
});
