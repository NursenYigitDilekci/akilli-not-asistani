import { randomUUID } from 'expo-crypto';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../auth/AuthProvider';
import { CategoryManager } from '../components/CategoryManager';
import { FailedInputList } from '../components/FailedInputList';
import { NoteList } from '../components/NoteList';
import { PendingInputList } from '../components/PendingInputList';
import { Section } from '../components/Section';
import { listCategories } from '../data/categoryRepository';
import { useDatabase } from '../data/DatabaseProvider';
import {
  createPendingInput,
  deleteOpenInput,
  listFailedInputs,
  listPendingInputs,
} from '../data/noteInputRepository';
import { listRecentNotes } from '../data/noteRepository';
import type { Category } from '../domain/category';
import type { Note } from '../domain/note';
import { isBlankNoteText, type NoteInput } from '../domain/noteInput';
import { useLocalQuery } from '../hooks/useLocalQuery';
import {
  blockedMessage,
  outcomeMessage,
  processorLabel,
  type RemoteEngine,
} from '../processing/outcomeMessage';
import type { ProcessorKind } from '../processing/processor';
import { useProcessing } from '../processing/ProcessingProvider';

type Feedback = { kind: 'success' | 'error'; message: string };

/** Uyarı metni: işlemenin nerede ve neyle yapıldığını dürüstçe söyler (mock AI gibi sunulmaz). */
function processingNotice(kind: ProcessorKind, engine: RemoteEngine | null): string {
  if (kind === 'mock') {
    return 'Geliştirme önizlemesi: kategorilere ayırma kural tabanlı bir simülasyondur, gerçek yapay zekâ değildir. Veriler yalnız bu cihazda kalır.';
  }
  const engineText =
    engine === 'claude'
      ? 'Claude yapay zekâsı kullanılıyor'
      : engine === 'mock'
        ? 'sunucu şu an simülasyon modunda; gerçek yapay zekâ değildir'
        : 'işleme motoru ilk işlemde gösterilir';
  return `Kategorilere ayırma güvenli sunucuda yapılır (${engineText}). Notlar cihazda kalır; işleme için yalnız giriş metni ve kategori adları gönderilir.`;
}

/**
 * Ana ekran. Kaydet, girişi cihazda kalıcı «bekleyen giriş» olarak saklar (FR-02, FR-04);
 * ardından işleme arka planda başlar ve kullanıcı yeni giriş yazabilir (ADR-004, AC-17).
 * İşlemci: backend yapılandırılmamışsa kural tabanlı mock, ekranda «simülasyon» (ADR-014); aksi
 * halde güvenli sunucu, motor ekranda belirtilir (ADR-016). Girişsizken girişler bekler (D-09).
 * İşlenemeyen girişler ayrı «İşlenemedi» kartlarında görünür (D-04, D-11).
 */
export function HomeScreen() {
  const db = useDatabase();
  const pending = useLocalQuery<NoteInput[]>(listPendingInputs, []);
  const failed = useLocalQuery<NoteInput[]>(listFailedInputs, []);
  const categories = useLocalQuery<Category[]>(listCategories, []);
  const recentNotes = useLocalQuery<Note[]>(listRecentNotes, []);
  const reloadPending = pending.reload;
  const reloadFailed = failed.reload;
  const reloadCategories = categories.reload;
  const reloadRecentNotes = recentNotes.reload;
  const processing = useProcessing();
  const { run: runProcessing } = processing;
  const { engine } = processing;
  const { processorKind, processingId, offline, blocked, lastOutcome, version } =
    processing.state;
  const label = processorLabel(processorKind, engine);
  const lastMessage = outcomeMessage(lastOutcome, label);
  const auth = useAuth();

  // Ekran her odaklandığında bekleyen girişlerin işlenmesini tetikle.
  useFocusEffect(
    useCallback(() => {
      runProcessing();
    }, [runProcessing]),
  );

  // Bir giriş işlendikçe (veya sonucu atıldıkça) listeleri yeniden oku.
  useEffect(() => {
    if (version === 0) {
      return;
    }
    void Promise.all([reloadPending(), reloadFailed(), reloadCategories(), reloadRecentNotes()]);
  }, [version, reloadPending, reloadFailed, reloadCategories, reloadRecentNotes]);

  // «İşlenemedi» kartında bir işlemden sonra: listeleri yenile, tekrar denemeyi başlat.
  async function handleFailedChanged() {
    await Promise.all([reloadPending(), reloadFailed(), reloadRecentNotes(), reloadCategories()]);
    runProcessing();
  }

  // Kategori silinince notlar Gelen Kutusu'na geçer; son notlardaki kategori adı da yenilenmeli.
  async function handleCategoriesChanged() {
    await Promise.all([categories.reload(), recentNotes.reload()]);
  }

  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // State güncellemesi eşzamansız olduğundan çift dokunmayı ref ile anında engelliyoruz (AC-15).
  const savingRef = useRef(false);
  // Aynı metnin tekrar denemesi aynı kimliği kullanır; böylece mükerrer giriş oluşmaz.
  const inputIdRef = useRef<string | null>(null);

  const saveDisabled = saving || isBlankNoteText(text);

  function handleChangeText(value: string) {
    setText(value);
    setFeedback(null);
    inputIdRef.current = null;
  }

  async function handleSave() {
    if (savingRef.current || isBlankNoteText(text)) {
      return;
    }
    savingRef.current = true;
    setSaving(true);

    const id = inputIdRef.current ?? randomUUID();
    inputIdRef.current = id;

    try {
      await createPendingInput(db, { id, rawText: text, createdAt: new Date().toISOString() });
    } catch {
      // Metin alanda kalır; kullanıcı tekrar deneyebilir (AC-16).
      setFeedback({ kind: 'error', message: 'Kaydedilemedi. Metniniz duruyor; tekrar deneyin.' });
      savingRef.current = false;
      setSaving(false);
      return;
    }

    inputIdRef.current = null;
    setText('');
    setFeedback({ kind: 'success', message: 'Kaydedildi.' });
    savingRef.current = false;
    setSaving(false);
    await reloadPending();
    runProcessing();
  }

  function handleDelete(input: NoteInput) {
    Alert.alert('Girişi sil', 'Bu bekleyen giriş kalıcı olarak silinecek.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteOpenInput(db, input.id);
          } catch {
            Alert.alert('Silinemedi', 'Giriş silinemedi. Lütfen tekrar deneyin.');
          }
          await reloadPending();
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.titleRow}>
            <Text style={styles.appTitle}>Akıllı Not Asistanı</Text>
            {auth.config !== null && (
              <Link href="/account" style={styles.accountLink} accessibilityRole="link">
                {auth.session !== null ? 'Hesap' : 'Giriş yap'}
              </Link>
            )}
          </View>

          <View style={styles.notice}>
            <Text style={styles.noticeText}>{processingNotice(processorKind, engine)}</Text>
          </View>

          {blocked !== null && pending.data.length > 0 && (
            <View style={styles.blocked}>
              <Text style={styles.blockedText}>{blockedMessage(blocked)}</Text>
              <Link href="/account" style={styles.accountLink} accessibilityRole="link">
                {blocked === 'signed_out' ? 'Giriş yap' : 'Hesabı değiştir'}
              </Link>
            </View>
          )}

          <TextInput
            style={styles.input}
            value={text}
            onChangeText={handleChangeText}
            editable={!saving}
            placeholder="Aklındakini yaz…"
            placeholderTextColor="#9ca3af"
            multiline
            textAlignVertical="top"
            accessibilityLabel="Not metni"
          />

          <Pressable
            onPress={handleSave}
            disabled={saveDisabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: saveDisabled, busy: saving }}
            style={({ pressed }) => [
              styles.button,
              saveDisabled && styles.buttonDisabled,
              pressed && !saveDisabled && styles.buttonPressed,
            ]}
          >
            <Text style={styles.buttonText}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</Text>
          </Pressable>

          {feedback !== null && (
            <Text
              style={[styles.feedback, feedback.kind === 'error' && styles.feedbackError]}
              accessibilityLiveRegion="polite"
            >
              {feedback.message}
            </Text>
          )}

          {failed.data.length > 0 && (
            <Section title="İşlenemedi">
              <FailedInputList inputs={failed.data} onChanged={handleFailedChanged} />
            </Section>
          )}

          <Section title="Bekleyen girişler">
            {pending.status === 'error' ? (
              <Text style={styles.feedbackError}>Bekleyen girişler yüklenemedi.</Text>
            ) : (
              <>
                {lastMessage !== null && (
                  <Text
                    style={[
                      styles.outcome,
                      lastMessage.kind === 'error' && styles.feedbackError,
                    ]}
                    accessibilityLiveRegion="polite"
                  >
                    {lastMessage.text}
                  </Text>
                )}
                <PendingInputList
                  inputs={pending.data}
                  processingId={processingId}
                  offline={offline}
                  blocked={blocked}
                  processorLabel={label}
                  onDelete={handleDelete}
                />
              </>
            )}
          </Section>

          <Section title="Kategoriler">
            {categories.status === 'error' ? (
              <Text style={styles.feedbackError}>Kategoriler yüklenemedi.</Text>
            ) : (
              <CategoryManager categories={categories.data} onChanged={handleCategoriesChanged} />
            )}
          </Section>

          <Section title="Son notlar">
            {recentNotes.status === 'error' ? (
              <Text style={styles.feedbackError}>Notlar yüklenemedi.</Text>
            ) : (
              <NoteList
                notes={recentNotes.data}
                showCategory
                emptyMessage="Henüz not yok. Kaydettiğin girişler kategorilere ayrılınca burada görünür."
              />
            )}
          </Section>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  appTitle: {
    flexShrink: 1,
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  accountLink: {
    marginLeft: 12,
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  blocked: {
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#fee2e2',
  },
  blockedText: {
    fontSize: 13,
    color: '#991b1b',
    marginBottom: 6,
  },
  notice: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#fef3c7',
  },
  noticeText: {
    fontSize: 13,
    color: '#92400e',
  },
  input: {
    marginTop: 16,
    minHeight: 120,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: '#111827',
  },
  button: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#2563eb',
  },
  buttonDisabled: {
    backgroundColor: '#93c5fd',
  },
  buttonPressed: {
    backgroundColor: '#1d4ed8',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  feedback: {
    marginTop: 8,
    fontSize: 14,
    color: '#047857',
  },
  outcome: {
    marginBottom: 8,
    fontSize: 13,
    color: '#374151',
  },
  feedbackError: {
    fontSize: 14,
    color: '#b91c1c',
  },
});
