import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Note } from '../domain/note';
import { EmptyState } from './Section';

type Props = {
  notes: readonly Note[];
  emptyMessage: string;
  /** Ana ekrandaki karışık listede notun kategorisini göster. */
  showCategory?: boolean;
};

/** Not listesi; bir nota dokununca düzenleme ekranı açılır. */
export function NoteList({ notes, emptyMessage, showCategory = false }: Props) {
  if (notes.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  return (
    <View>
      {notes.map((note) => (
        <Pressable
          key={note.id}
          onPress={() => router.push({ pathname: '/note/[id]', params: { id: note.id } })}
          accessibilityRole="button"
          accessibilityHint="Notu açar"
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        >
          <Text style={styles.text} numberOfLines={3}>
            {note.text}
          </Text>
          {showCategory && <Text style={styles.category}>{note.categoryName}</Text>}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  rowPressed: {
    backgroundColor: '#f3f4f6',
  },
  text: {
    fontSize: 15,
    color: '#111827',
    lineHeight: 21,
  },
  category: {
    marginTop: 4,
    fontSize: 13,
    color: '#6b7280',
  },
});
