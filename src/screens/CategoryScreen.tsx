import { Stack } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { FailedInputList } from '../components/FailedInputList';
import { NoteList } from '../components/NoteList';
import { EmptyState, Section } from '../components/Section';
import { getCategory } from '../data/categoryRepository';
import type { SqlExecutor } from '../data/database';
import { listFailedInputs } from '../data/noteInputRepository';
import { listNotesByCategory } from '../data/noteRepository';
import type { Category } from '../domain/category';
import type { Note } from '../domain/note';
import type { NoteInput } from '../domain/noteInput';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { useProcessing } from '../processing/ProcessingProvider';

type Props = { categoryId: string };

type CategoryDetail = { category: Category | null; notes: Note[]; failed: NoteInput[] };

/**
 * Bir kategorinin notları (PRD: notları kategori altında ve Gelen Kutusu'nda görüntüleme).
 * Gelen Kutusu'nda «İşlenemedi» kartları notlardan ayrı, üstte gösterilir (D-04).
 */
export function CategoryScreen({ categoryId }: Props) {
  const load = useCallback(
    async (db: SqlExecutor): Promise<CategoryDetail> => {
      const category = await getCategory(db, categoryId);
      return {
        category,
        notes: await listNotesByCategory(db, categoryId),
        failed: category?.isInbox === true ? await listFailedInputs(db) : [],
      };
    },
    [categoryId],
  );
  const { data, status, reload } = useLocalQuery<CategoryDetail>(load, {
    category: null,
    notes: [],
    failed: [],
  });
  const { state, run } = useProcessing();

  // Ekran açıkken işlenen girişlerin notları da görünsün.
  useEffect(() => {
    if (state.version > 0) {
      void reload();
    }
  }, [state.version, reload]);

  async function handleFailedChanged() {
    await reload();
    run();
  }

  return (
    // iOS'ta içerik başlık çubuğunun altında başlamasın.
    <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen options={{ title: data.category?.name ?? 'Kategori' }} />
      {status === 'error' && <Text style={styles.error}>Notlar yüklenemedi.</Text>}
      {status === 'ready' && data.category === null && (
        <EmptyState message="Kategori bulunamadı; silinmiş olabilir." />
      )}
      {status === 'ready' && data.category !== null && (
        <>
          {data.failed.length > 0 && (
            <Section title="İşlenemedi">
              <FailedInputList inputs={data.failed} onChanged={handleFailedChanged} />
            </Section>
          )}
          {data.failed.length > 0 ? (
            <Section title="Notlar">
              <NoteList notes={data.notes} emptyMessage="Bu kategoride not yok." />
            </Section>
          ) : (
            <NoteList notes={data.notes} emptyMessage="Bu kategoride not yok." />
          )}
        </>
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
