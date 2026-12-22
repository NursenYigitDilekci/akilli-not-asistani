import { randomUUID } from 'expo-crypto';
import { router, usePreventRemove } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Section } from '../components/Section';
import { TaskControls } from '../components/TaskControls';
import { listCategories } from '../data/categoryRepository';
import type { SqlExecutor } from '../data/database';
import { useDatabase } from '../data/DatabaseProvider';
import { deleteNote, getNote, moveNote, updateNoteText } from '../data/noteRepository';
import { INBOX_CATEGORY_ID } from '../data/schema';
import { acceptCategorySuggestion, dismissCategorySuggestion } from '../data/suggestionRepository';
import type { Category } from '../domain/category';
import { noteErrorMessage, type Note } from '../domain/note';
import { useAutosaveText } from '../hooks/useAutosaveText';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { type Palette, useThemedStyles } from '../ui/theme';

type Props = { noteId: string };

type NoteDetail = { note: Note | null; categories: Category[] };

type Feedback = { kind: 'success' | 'error'; message: string };

/** Not düzenleme (AC-07; metin kendiliğinden kaydedilir, ADR-027), tür/tamamlanma/tarih (ADR-018), kategori değiştirme (AC-09) ve silme (AC-08). */
export function NoteScreen({ noteId }: Props) {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const load = useCallback(
    async (exec: SqlExecutor): Promise<NoteDetail> => ({
      note: await getNote(exec, noteId),
      categories: await listCategories(exec),
    }),
    [noteId],
  );
  const { data, status, reload } = useLocalQuery<NoteDetail>(load, { note: null, categories: [] });

  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const busyRef = useRef(false);

  const saveText = useCallback(
    async (value: string) => {
      const result = await updateNoteText(db, noteId, value, new Date().toISOString());
      if (!result.ok) {
        throw new Error(result.error);
      }
    },
    [db, noteId],
  );
  const editor = useAutosaveText(data.note?.text ?? '', saveText);

  // Kaydedilmemiş metinle çıkılırsa önce kaydedilir; kaydedilemezse karar kullanıcınındır.
  const allowLeave = usePreventRemove(editor.pending, ({ repeat }) => {
    void editor.flush().then((ok) => {
      if (ok) {
        repeat();
        return;
      }
      Alert.alert('Kaydedilemedi', 'Son değişiklik kaydedilemedi. Çıkarsan kaybolur.', [
        { text: 'Notta kal', style: 'cancel' },
        { text: 'Kaydetmeden çık', style: 'destructive', onPress: repeat },
      ]);
    });
  });

  async function runExclusive(task: () => Promise<void>) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    try {
      await task();
    } finally {
      busyRef.current = false;
    }
  }

  if (status === 'error') {
    return (
      <ScrollView contentContainerStyle={styles.padded} contentInsetAdjustmentBehavior="automatic">
        <Text style={styles.error}>Not yüklenemedi.</Text>
      </ScrollView>
    );
  }
  if (status === 'loading') {
    return null;
  }
  const note = data.note;
  if (note === null) {
    return (
      <ScrollView contentContainerStyle={styles.padded} contentInsetAdjustmentBehavior="automatic">
        <Text style={styles.muted}>Not bulunamadı; silinmiş olabilir.</Text>
      </ScrollView>
    );
  }

  function handleMove(category: Category) {
    if (note === null || category.id === note.categoryId) {
      return;
    }
    void runExclusive(async () => {
      try {
        const result = await moveNote(db, noteId, category.id, new Date().toISOString());
        setFeedback(
          result.ok
            ? { kind: 'success', message: `«${category.name}» kategorisine taşındı.` }
            : { kind: 'error', message: noteErrorMessage(result.error) },
        );
      } catch {
        setFeedback({ kind: 'error', message: 'Taşınamadı. Tekrar dene.' });
      }
      await reload();
    });
  }

  // AI'ın önerdiği kategori (BL-07): yalnız not Gelen Kutusu'ndaysa gösterilir; kategoriyi
  // oluşturan ve taşıyan kullanıcının onayıdır.
  const suggestion = note.categoryId === INBOX_CATEGORY_ID ? note.suggestedCategory : null;

  function handleSuggestion(accept: boolean) {
    if (suggestion === null) {
      return;
    }
    void runExclusive(async () => {
      try {
        if (accept) {
          const result = await acceptCategorySuggestion(db, {
            name: suggestion,
            noteIds: [noteId],
            newCategoryId: randomUUID(),
            now: new Date().toISOString(),
          });
          setFeedback(
            result.ok
              ? {
                  kind: 'success',
                  message: result.created
                    ? `«${result.categoryName}» oluşturuldu ve not taşındı.`
                    : `«${result.categoryName}» kategorisine taşındı.`,
                }
              : { kind: 'error', message: 'Öneri uygulanamadı.' },
          );
        } else {
          await dismissCategorySuggestion(db, [noteId]);
          setFeedback({ kind: 'success', message: 'Öneri kapatıldı; not Gelen Kutusu’nda.' });
        }
      } catch {
        setFeedback({ kind: 'error', message: 'Kaydedilemedi. Tekrar dene.' });
      }
      await reload();
    });
  }

  function confirmDelete() {
    Alert.alert('Notu sil', 'Bu not kalıcı olarak silinecek.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () =>
          void runExclusive(async () => {
            try {
              await deleteNote(db, noteId);
            } catch {
              Alert.alert('Silinemedi', 'Not silinemedi. Tekrar dene.');
              return;
            }
            // Silinen notun bekleyen metni kaydedilmeye çalışılmasın.
            editor.discard();
            allowLeave();
            router.back();
          }),
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.padded}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <TextInput
          style={styles.input}
          value={editor.text}
          onChangeText={(value) => {
            editor.change(value);
            setFeedback(null);
          }}
          onBlur={() => void editor.finish(reload)}
          multiline
          textAlignVertical="top"
          accessibilityLabel="Not metni"
          accessibilityHint="Değişiklikler kendiliğinden kaydedilir"
        />
        {editor.status === 'failed' ? (
          <View accessibilityLiveRegion="polite">
            <Text style={[styles.saveState, styles.error]}>
              Kaydedilemedi. Metnin burada duruyor.
            </Text>
            <Pressable
              onPress={() => void editor.flush()}
              accessibilityRole="button"
              style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
            >
              <Text style={styles.retryText}>Tekrar dene</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.saveState}>
            {editor.blank
              ? 'Boş not kaydedilmez; önceki metin korunur.'
              : editor.pending
                ? 'Kaydediliyor…'
                : editor.status === 'saved'
                  ? 'Kaydedildi ✓'
                  : 'Değişiklikler kendiliğinden kaydedilir.'}
          </Text>
        )}
        {feedback !== null && (
          <Text
            style={[styles.feedback, feedback.kind === 'error' && styles.error]}
            accessibilityLiveRegion="polite"
          >
            {feedback.message}
          </Text>
        )}

        <TaskControls
          note={note}
          onChanged={(result) => {
            setFeedback(result);
            void reload();
          }}
        />

        <Section title="Kategori">
          {suggestion !== null && (
            <View style={styles.suggestion}>
              <Text style={styles.suggestionText}>AI önerisi: «{suggestion}» adlı kategori</Text>
              <View style={styles.suggestionActions}>
                <Pressable
                  onPress={() => handleSuggestion(true)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.suggestionAccept, pressed && styles.dimmed]}
                >
                  <Text style={styles.suggestionAcceptText}>Kabul et</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSuggestion(false)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.suggestionDismiss, pressed && styles.dimmed]}
                >
                  <Text style={styles.suggestionDismissText}>Gerek yok</Text>
                </Pressable>
              </View>
            </View>
          )}
          {data.categories.map((category) => {
            const selected = category.id === note.categoryId;
            return (
              <Pressable
                key={category.id}
                onPress={() => handleMove(category)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={({ pressed }) => [styles.categoryRow, pressed && styles.dimmed]}
              >
                <View style={[styles.radio, selected && styles.radioSelected]} />
                <Text style={[styles.categoryName, selected && styles.categorySelected]}>
                  {category.name}
                </Text>
              </Pressable>
            );
          })}
        </Section>

        <Pressable
          onPress={confirmDelete}
          accessibilityRole="button"
          style={({ pressed }) => [styles.deleteButton, pressed && styles.dimmed]}
        >
          <Text style={styles.deleteText}>Notu sil</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    suggestion: {
      marginBottom: 12,
      padding: 12,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
    },
    suggestionText: {
      fontSize: 15,
      color: colors.text,
    },
    suggestionActions: {
      marginTop: 8,
      flexDirection: 'row',
      gap: 8,
    },
    suggestionAccept: {
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: 8,
      backgroundColor: colors.accent,
      justifyContent: 'center',
    },
    suggestionAcceptText: {
      color: colors.onAccent,
      fontWeight: '600',
    },
    suggestionDismiss: {
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'center',
    },
    suggestionDismissText: {
      color: colors.text,
    },
    flex: {
      flex: 1,
    },
    padded: {
      padding: 20,
      paddingBottom: 40,
    },
    muted: {
      fontSize: 15,
      color: colors.textMuted,
    },
    input: {
      minHeight: 120,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: 10,
      padding: 12,
      fontSize: 16,
      color: colors.text,
    },
    saveState: {
      marginTop: 8,
      fontSize: 13,
      color: colors.textMuted,
    },
    retry: {
      minHeight: 44,
      alignSelf: 'flex-start',
      justifyContent: 'center',
    },
    retryText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.accent,
    },
    pressed: {
      opacity: 0.6,
    },
    feedback: {
      marginTop: 8,
      fontSize: 14,
      color: colors.success,
    },
    error: {
      fontSize: 14,
      color: colors.danger,
    },
    categoryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
    },
    radio: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: colors.placeholder,
      marginRight: 10,
    },
    radioSelected: {
      borderColor: colors.accent,
      backgroundColor: colors.accent,
    },
    categoryName: {
      fontSize: 16,
      color: colors.text,
    },
    categorySelected: {
      fontWeight: '600',
    },
    deleteButton: {
      marginTop: 32,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.dangerSoft,
    },
    deleteText: {
      color: colors.danger,
      fontSize: 16,
      fontWeight: '600',
    },
  });
