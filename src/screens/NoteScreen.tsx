import { router } from 'expo-router';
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
import type { Category } from '../domain/category';
import { noteErrorMessage, type Note } from '../domain/note';
import { isBlankNoteText } from '../domain/noteInput';
import { useLocalQuery } from '../hooks/useLocalQuery';
import {
  type Palette,
  useThemedStyles,
} from '../ui/theme';

type Props = { noteId: string };

type NoteDetail = { note: Note | null; categories: Category[] };

type Feedback = { kind: 'success' | 'error'; message: string };

/** Not düzenleme (AC-07), tür/tamamlanma/tarih (ADR-018), kategori değiştirme (AC-09) ve silme (AC-08). */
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

  // null: kullanıcı henüz metne dokunmadı, kayıtlı metin gösterilir.
  const [draft, setDraft] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const busyRef = useRef(false);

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

  const text = draft ?? note.text;
  const dirty = draft !== null && draft.trim() !== note.text;
  const saveDisabled = !dirty || isBlankNoteText(text);

  function handleSave() {
    void runExclusive(async () => {
      try {
        const result = await updateNoteText(db, noteId, text, new Date().toISOString());
        if (!result.ok) {
          setFeedback({ kind: 'error', message: noteErrorMessage(result.error) });
          return;
        }
        setDraft(null);
        setFeedback({ kind: 'success', message: 'Kaydedildi.' });
      } catch {
        // Düzenlenen metin alanda kalır.
        setFeedback({ kind: 'error', message: 'Kaydedilemedi. Tekrar deneyin.' });
        return;
      }
      await reload();
    });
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
        setFeedback({ kind: 'error', message: 'Taşınamadı. Tekrar deneyin.' });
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
              Alert.alert('Silinemedi', 'Not silinemedi. Tekrar deneyin.');
              return;
            }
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
      >
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={(value) => {
            setDraft(value);
            setFeedback(null);
          }}
          multiline
          textAlignVertical="top"
          accessibilityLabel="Not metni"
        />
        <Pressable
          onPress={handleSave}
          disabled={saveDisabled}
          accessibilityRole="button"
          accessibilityState={{ disabled: saveDisabled }}
          style={[styles.button, saveDisabled && styles.buttonDisabled]}
        >
          <Text style={styles.buttonText}>Kaydet</Text>
        </Pressable>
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
          {data.categories.map((category) => {
            const selected = category.id === note.categoryId;
            return (
              <Pressable
                key={category.id}
                onPress={() => handleMove(category)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={styles.categoryRow}
              >
                <View style={[styles.radio, selected && styles.radioSelected]} />
                <Text style={[styles.categoryName, selected && styles.categorySelected]}>
                  {category.name}
                </Text>
              </Pressable>
            );
          })}
        </Section>

        <Pressable onPress={confirmDelete} accessibilityRole="button" style={styles.deleteButton}>
          <Text style={styles.deleteText}>Notu sil</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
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
  button: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: colors.accent,
  },
  buttonDisabled: {
    backgroundColor: colors.accentDisabled,
  },
  buttonText: {
    color: colors.onAccent,
    fontSize: 16,
    fontWeight: '600',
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
