import { Stack } from 'expo-router';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { NoteList } from '../components/NoteList';
import { EmptyState } from '../components/Section';
import { getCategory } from '../data/categoryRepository';
import type { SqlExecutor } from '../data/database';
import { listNotesByCategory } from '../data/noteRepository';
import type { Category } from '../domain/category';
import type { Note } from '../domain/note';
import { useLocalQuery } from '../hooks/useLocalQuery';

type Props = { categoryId: string };

type CategoryDetail = { category: Category | null; notes: Note[] };

/** Bir kategorinin notları (PRD: notları kategori altında ve Gelen Kutusu'nda görüntüleme). */
export function CategoryScreen({ categoryId }: Props) {
  const load = useCallback(
    async (db: SqlExecutor): Promise<CategoryDetail> => ({
      category: await getCategory(db, categoryId),
      notes: await listNotesByCategory(db, categoryId),
    }),
    [categoryId],
  );
  const { data, status } = useLocalQuery<CategoryDetail>(load, { category: null, notes: [] });

  return (
    // iOS'ta içerik başlık çubuğunun altında başlamasın.
    <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen options={{ title: data.category?.name ?? 'Kategori' }} />
      {status === 'error' && <Text style={styles.error}>Notlar yüklenemedi.</Text>}
      {status === 'ready' && data.category === null && (
        <EmptyState message="Kategori bulunamadı; silinmiş olabilir." />
      )}
      {status === 'ready' && data.category !== null && (
        <NoteList notes={data.notes} emptyMessage="Bu kategoride not yok." />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
  },
  error: {
    fontSize: 14,
    color: '#b91c1c',
  },
});
