import { Stack } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { FailedInputList } from '../components/FailedInputList';
import { Hint } from '../components/Hint';
import { NoteList } from '../components/NoteList';
import { SuggestionList } from '../components/SuggestionList';
import { EmptyState, Section } from '../components/Section';
import { getCategory } from '../data/categoryRepository';
import type { SqlExecutor } from '../data/database';
import { emitDataChanged } from '../data/dataEvents';
import { useDatabase } from '../data/DatabaseProvider';
import { listFailedInputs } from '../data/noteInputRepository';
import { deleteNotesInCategory, listNotesByCategory } from '../data/noteRepository';
import { type CategorySuggestion, listCategorySuggestions } from '../data/suggestionRepository';
import type { Category } from '../domain/category';
import type { Note } from '../domain/note';
import type { NoteInput } from '../domain/noteInput';
import { TRASH_RETENTION_DAYS } from '../domain/trash';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { useNoteUndo } from '../hooks/useNoteUndo';
import { useProcessing } from '../processing/ProcessingProvider';
import { type Palette, useThemedStyles } from '../ui/theme';

type Props = { categoryId: string };

type CategoryDetail = {
  category: Category | null;
  notes: Note[];
  failed: NoteInput[];
  /** Yalnız Gelen Kutusu'nda: AI kategori önerileri (BL-07). */
  suggestions: CategorySuggestion[];
};

/**
 * Bir kategorinin notları (PRD: notları kategori altında ve Gelen Kutusu'nda görüntüleme).
 * Gelen Kutusu'nda «İşlenemedi» kartları notlardan ayrı, üstte gösterilir (D-04). Gelen Kutusu'nda
 * «Tümünü sil» (her kategoride) ekranda görünen notları onayla siler; «İşlenemedi» kartlarına
 * dokunmaz (AC-29). Kategorinin kendisi silinmez.
 */
export function CategoryScreen({ categoryId }: Props) {
  const styles = useThemedStyles(makeStyles);
  const load = useCallback(
    async (db: SqlExecutor): Promise<CategoryDetail> => {
      const category = await getCategory(db, categoryId);
      return {
        category,
        notes: await listNotesByCategory(db, categoryId),
        failed: category?.isInbox === true ? await listFailedInputs(db) : [],
        suggestions: category?.isInbox === true ? await listCategorySuggestions(db) : [],
      };
    },
    [categoryId],
  );
  const { data, status, reload } = useLocalQuery<CategoryDetail>(load, {
    category: null,
    notes: [],
    failed: [],
    suggestions: [],
  });
  const { state, run } = useProcessing();
  const db = useDatabase();
  const offerUndo = useNoteUndo();
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);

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

  function confirmDeleteAll() {
    // Onay penceresi açıkken liste değişse bile yalnız kullanıcının gördüğü notlar silinir.
    const ids = data.notes.map((note) => note.id);
    if (ids.length === 0 || deletingRef.current) {
      return;
    }
    Alert.alert(
      'Tümünü sil',
      data.category?.isInbox === true
        ? `Kategorisiz ${ids.length} not çöp kutusuna taşınacak; ${TRASH_RETENTION_DAYS} gün içinde geri getirebilirsin. “İşlenemedi” kartları silinmez.`
        : `“${data.category?.name ?? ''}” kategorisindeki ${ids.length} not çöp kutusuna taşınacak; ${TRASH_RETENTION_DAYS} gün içinde geri getirebilirsin. Kategori kalır.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Tümünü sil',
          style: 'destructive',
          onPress: () => void deleteAll(ids),
        },
      ],
    );
  }

  async function deleteAll(ids: string[]) {
    if (deletingRef.current) {
      return;
    }
    deletingRef.current = true;
    setDeleting(true);
    try {
      offerUndo(await deleteNotesInCategory(db, categoryId, ids));
    } catch {
      Alert.alert('Silinemedi', 'Notlar silinemedi. Tekrar dene.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
      await reload();
      emitDataChanged();
    }
  }

  const showDeleteAll = data.category !== null && data.notes.length > 0;
  const deleteAllButton = showDeleteAll ? (
    <Pressable
      onPress={confirmDeleteAll}
      disabled={deleting}
      accessibilityRole="button"
      accessibilityState={{ disabled: deleting }}
      accessibilityHint="Bu kategorideki notları onaydan sonra siler"
      hitSlop={8}
      style={({ pressed }) => [styles.deleteAll, pressed && styles.deleteAllPressed]}
    >
      <Text style={styles.deleteAllText}>
        {deleting ? 'Siliniyor…' : `Tümünü sil (${data.notes.length})`}
      </Text>
    </Pressable>
  ) : null;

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
          {data.category.isInbox && data.notes.length > 0 && <Hint id="inbox" />}
          {data.suggestions.length > 0 && (
            <SuggestionList suggestions={data.suggestions} onChanged={() => reload()} />
          )}
          {data.failed.length > 0 && (
            <Section title="İşlenemedi">
              <FailedInputList inputs={data.failed} onChanged={handleFailedChanged} />
            </Section>
          )}
          {data.failed.length > 0 ? (
            <Section title="Notlar">
              {deleteAllButton}
              <NoteList
                notes={data.notes}
                emptyMessage="Bu kategoride not yok."
                onChanged={reload}
              />
            </Section>
          ) : (
            <>
              {deleteAllButton}
              <NoteList
                notes={data.notes}
                emptyMessage="Bu kategoride not yok."
                onChanged={reload}
              />
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    content: {
      padding: 20,
    },
    error: {
      fontSize: 14,
      color: colors.danger,
    },
    deleteAll: {
      alignSelf: 'flex-end',
      marginBottom: 8,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 8,
    },
    deleteAllPressed: {
      backgroundColor: colors.dangerSoft,
    },
    deleteAllText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.danger,
    },
  });
