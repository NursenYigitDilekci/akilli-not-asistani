import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { Button } from '../components/Buttons';
import { FailedInputList } from '../components/FailedInputList';
import { GettingStartedCard } from '../components/GettingStartedCard';
import { Hint } from '../components/Hint';
import { NoteList } from '../components/NoteList';
import { PendingInputList } from '../components/PendingInputList';
import { PinnedNotes } from '../components/PinnedNotes';
import { ResurfaceCard } from '../components/ResurfaceCard';
import { Section } from '../components/Section';
import { TabHeader } from '../components/TabHeader';
import { TodayPanel } from '../components/TodayPanel';
import { VoiceInputButton } from '../components/VoiceInputButton';
import { getAiConsentAt } from '../data/consentRepository';
import type { SqlExecutor } from '../data/database';
import { useDatabase } from '../data/DatabaseProvider';
import { createPendingInputFromDraft } from '../data/draftRepository';
import {
  deleteOpenInput,
  listFailedInputs,
  listPendingInputs,
} from '../data/noteInputRepository';
import {
  getResurfacedNote,
  listNotesByIds,
  listOpenTasks,
  listPinnedNotes,
  type ResurfacedNote,
} from '../data/noteRepository';
import {
  finishOnboarding,
  getOnboardingData,
  type OnboardingData,
} from '../data/onboardingRepository';
import { setSetting } from '../data/settingsRepository';
import { localDateKey } from '../domain/localDate';
import type { Note } from '../domain/note';
import {
  isBlankNoteText,
  isTooLongForAi,
  MAX_AI_TEXT_LENGTH,
  type NoteInput,
} from '../domain/noteInput';
import { EXAMPLE_TEXT, onboardingSteps } from '../domain/onboarding';
import { RESURFACE_HIDDEN_ON_KEY } from '../domain/resurface';
import { useDraftText } from '../hooks/useDraftText';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { parseCaptureText } from '../shortcuts/capture';
import { useQuickActions } from '../shortcuts/useQuickActions';
import { appendDictation } from '../voice/dictation';
import {
  blockedAction,
  blockedMessage,
  outcomeMessage,
  processorLabel,
} from '../processing/outcomeMessage';
import { useProcessing } from '../processing/ProcessingProvider';
import { isSimulation } from '../processing/processingInfo';
import { tapFeedback } from '../ui/haptics';
import {
  font,
  MIN_TOUCH,
  type Palette,
  radius,
  spacing,
  useColors,
  useThemedStyles,
} from '../ui/theme';

/** `saved`: giriş kaydedildi; metin, girişin o anki durumuna göre seçilir. */
type Feedback = { kind: 'saved'; inputId: string } | { kind: 'error'; message: string };

const loadResurfaced = (db: Parameters<typeof getResurfacedNote>[0]) =>
  getResurfacedNote(db, new Date());

/**
 * Ana ekran — yazmaya odaklı, ADHD dostu düzen (ADR-017). Kaydet, girişi cihazda kalıcı
 * «bekleyen giriş» olarak saklar (FR-02, FR-04); işleme arka planda başlar ve kullanıcı yeni giriş
 * yazabilir (ADR-004, AC-17). İşlemci: backend yoksa kural tabanlı mock, sunucuda gerçek AI
 * (ADR-014, ADR-016). Ayrıntı Ayarlar → Hakkında'da; gerçek AI kullanılmıyorsa burada küçük
 * «Simülasyon» uyarısı kalır (mock gerçek AI gibi sunulmaz). Girişsizken girişler
 * bekler (D-09). İşlenemeyen girişler ayrı «İşlenemedi» kartlarında görünür (D-04, D-11).
 * Bekleyen ve İşlenemedi bölümleri yalnız doluyken görünür; kategori yönetimi `/categories`'te.
 */
export function HomeScreen() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const db = useDatabase();
  const pending = useLocalQuery<NoteInput[]>(listPendingInputs, []);
  const failed = useLocalQuery<NoteInput[]>(listFailedInputs, []);
  const resurfaced = useLocalQuery<ResurfacedNote | null>(loadResurfaced, null);
  const openTasks = useLocalQuery<Note[]>(listOpenTasks, []);
  const pinned = useLocalQuery<Note[]>(listPinnedNotes, []);
  const auth = useAuth();
  const consent = useLocalQuery<string | null>(getAiConsentAt, null);
  const onboarding = useLocalQuery<OnboardingData | null>(getOnboardingData, null);
  const reloadOnboarding = onboarding.reload;
  const reloadOpenTasks = openTasks.reload;
  const reloadResurfaced = resurfaced.reload;
  const reloadPending = pending.reload;
  const reloadFailed = failed.reload;
  const processing = useProcessing();
  const { run: runProcessing } = processing;
  const { engine } = processing;
  const { processorKind, processingId, offline, blocked, lastOutcome, version } =
    processing.state;
  const label = processorLabel(processorKind, engine);
  const simulation = isSimulation(processorKind, engine);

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
    void Promise.all([reloadPending(), reloadFailed(), reloadOpenTasks(), reloadResurfaced()]);
  }, [version, reloadPending, reloadFailed, reloadOpenTasks, reloadResurfaced]);

  // «İşlenemedi» kartında bir işlemden sonra: listeleri yenile, tekrar denemeyi başlat.
  async function handleFailedChanged() {
    await Promise.all([reloadPending(), reloadFailed()]);
    runProcessing();
  }

  // «Başlarken» kartı (ADR-030): yalnız yeni kullanıcıda; adımlar bitince kalıcı olarak kapanır.
  const signedIn = auth.session !== null;
  const steps =
    onboarding.data === null || onboarding.data.finished
      ? null
      : onboardingSteps({
          backend: auth.config !== null,
          signedIn,
          consented: consent.data !== null,
          hasCategory: onboarding.data.hasCategory,
          hasInput: onboarding.data.hasInput,
        });
  const allStepsDone = steps !== null && steps.every((step) => step.done);
  // Saklanan oturum ve onay okunmadan gösterilmez; yapılmış adım bir an «eksik» görünmesin.
  const showGettingStarted =
    steps !== null && !allStepsDone && auth.ready && consent.status !== 'loading';

  useEffect(() => {
    if (allStepsDone) {
      // Yazılamazsa sonraki açılışta yeniden denenir.
      finishOnboarding(db).then(reloadOnboarding, () => undefined);
    }
  }, [allStepsDone, db, reloadOnboarding]);

  // Yazma alanı açılışta odaklanır; yeni kullanıcıda klavye kartı örtmesin diye odaklanmaz.
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const focusDecidedRef = useRef(false);
  const onboardingKnown = onboarding.status !== 'loading';
  const newUser = steps !== null;
  useEffect(() => {
    if (!onboardingKnown || focusDecidedRef.current) {
      return;
    }
    focusDecidedRef.current = true;
    if (!newUser) {
      inputRef.current?.focus();
    }
  }, [onboardingKnown, newUser]);

  async function handleHideGettingStarted() {
    try {
      await finishOnboarding(db);
    } catch {
      // Gizlenemezse kart yerinde kalır; veri kaybı yok.
    }
    await reloadOnboarding();
  }

  const { text, setText, flush: flushDraft, clear: clearDraft } = useDraftText(db);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // State güncellemesi eşzamansız olduğundan çift dokunmayı ref ile anında engelliyoruz (AC-15).
  const savingRef = useRef(false);
  // Aynı metnin tekrar denemesi aynı kimliği kullanır; böylece mükerrer giriş oluşmaz.
  const inputIdRef = useRef<string | null>(null);

  // «Not olarak kaydet» ile oluşan son not ve yeni girişle geride kalan sonuç mesajı.
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [dismissedOutcome, setDismissedOutcome] = useState<string | null>(null);

  // Sonuç mesajı, anlattığı giriş hâlâ o durumdayken görünür (ADR-031): silinen, not olarak
  // kaydedilen veya yeniden denenen girişin hatası ekranda kalmaz.
  const outcomeCurrent =
    lastOutcome !== null &&
    (lastOutcome.kind === 'failed'
      ? failed.data.some((input) => input.id === lastOutcome.inputId)
      : lastOutcome.kind === 'retrying'
        ? pending.data.some((input) => input.id === lastOutcome.inputId)
        : lastOutcome.inputId !== dismissedOutcome);
  const lastMessage = outcomeCurrent ? outcomeMessage(lastOutcome, label) : null;

  const newNoteKey =
    savedNoteId ??
    (outcomeCurrent && lastOutcome?.kind === 'applied' ? lastOutcome.noteIds.join('|') : '');
  const loadNewNotes = useMemo(() => {
    const ids = newNoteKey === '' ? [] : newNoteKey.split('|');
    return (exec: SqlExecutor) => listNotesByIds(exec, ids);
  }, [newNoteKey]);
  const newNotes = useLocalQuery<Note[]>(loadNewNotes, []);

  function handleSavedAsNote(noteId: string) {
    setSavedNoteId(noteId);
    setFeedback(null);
  }

  const savedText =
    feedback?.kind !== 'saved' || lastOutcome?.inputId === feedback.inputId
      ? null
      : offline || blocked !== null
        ? 'Kaydedildi ✓  Telefonunda bekliyor.'
        : 'Kaydedildi ✓  Kategorilere ayrılıyor.';
  const feedbackText = feedback?.kind === 'error' ? feedback.message : savedText;

  const saveDisabled = saving || isBlankNoteText(text);

  function handleChangeText(value: string) {
    setText(value);
    setFeedback(null);
    inputIdRef.current = null;
  }

  // Kısayol veya bağlantıyla gelen metin (akillinot://yaz?metin=…) alana eklenir, kaydedilmez
  // (BL-02). Her gelişte bir kez uygulanır (render sırasında durum ayarı; React'in önerdiği kalıp).
  const captureParams = useLocalSearchParams<{ metin?: string | string[]; t?: string }>();
  const captureText = parseCaptureText(captureParams.metin);
  const captureKey = captureText === null ? null : `${captureParams.t ?? ''}|${captureText}`;
  const [appliedCapture, setAppliedCapture] = useState<string | null>(null);
  if (captureKey !== null && captureText !== null && captureKey !== appliedCapture) {
    setAppliedCapture(captureKey);
    setText((current) => appendDictation(current, captureText));
  }
  // Metin değiştiyse kaydetme yeni kimlikle yapılır.
  useEffect(() => {
    inputIdRef.current = null;
  }, [appliedCapture]);
  useQuickActions();

  // Sesle yazılan metin alana eklenir (BL-01); kaydetmek kullanıcının elindedir.
  const handleDictation = useCallback((spoken: string) => {
    setText((current) => appendDictation(current, spoken));
    setFeedback(null);
    inputIdRef.current = null;
  }, [setText, setFeedback]);

  function handleExample() {
    // Örnek yalnız alana eklenir; kaydetmek kullanıcının elindedir.
    handleChangeText(appendDictation(text, EXAMPLE_TEXT));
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
      // Yazılmakta olan taslak bitsin; yoksa silinen taslağın yerine yeniden yazılabilir.
      await flushDraft();
      await createPendingInputFromDraft(db, {
        id,
        rawText: text,
        createdAt: new Date().toISOString(),
      });
    } catch {
      // Metin alanda kalır; kullanıcı tekrar deneyebilir (AC-16).
      setFeedback({ kind: 'error', message: 'Kaydedilemedi. Metnin duruyor; tekrar dene.' });
      tapFeedback('error');
      savingRef.current = false;
      setSaving(false);
      return;
    }

    inputIdRef.current = null;
    clearDraft();
    setFeedback({ kind: 'saved', inputId: id });
    setSavedNoteId(null);
    setDismissedOutcome(lastOutcome?.inputId ?? null);
    tapFeedback('success');
    savingRef.current = false;
    setSaving(false);
    await Promise.all([reloadPending(), reloadOnboarding()]);
    runProcessing();
  }

  async function handleHideResurfaced() {
    try {
      await setSetting(db, RESURFACE_HIDDEN_ON_KEY, localDateKey(new Date()));
    } catch {
      // Gizlenemezse kart yerinde kalır; veri kaybı yok.
    }
    await resurfaced.reload();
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
            Alert.alert('Silinemedi', 'Giriş silinemedi. Lütfen tekrar dene.');
          }
          await reloadPending();
        },
      },
    ]);
  }

  // Giriş ve onay eksikse kart zaten söyler; aynı uyarı iki kez görünmesin.
  const blockedShownInCard =
    showGettingStarted && (blocked === 'signed_out' || blocked === 'consent');
  const showPending = pending.status === 'error' || pending.data.length > 0;
  const today = localDateKey(new Date());

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TabHeader title="Aklında ne var?" />

          {simulation && (
            <View style={styles.badge}>
              <View style={styles.badgeDot} />
              <Text style={styles.badgeText}>Simülasyon · gerçek AI değil</Text>
            </View>
          )}

          {showGettingStarted && (
            <GettingStartedCard
              steps={steps}
              signedIn={signedIn}
              onExample={handleExample}
              onHide={() => void handleHideGettingStarted()}
            />
          )}

          {blocked !== null && pending.data.length > 0 && !blockedShownInCard && (
            <View style={styles.blocked}>
              <Text style={styles.blockedText}>{blockedMessage(blocked)}</Text>
              {blockedAction(blocked) !== null && (
                <Button
                  label={blockedAction(blocked)?.label ?? ''}
                  onPress={() => router.push(blockedAction(blocked)?.href ?? '/account')}
                />
              )}
            </View>
          )}

          <TextInput
            ref={inputRef}
            style={styles.input}
            value={text}
            onChangeText={handleChangeText}
            editable={!saving}
            placeholder="Düşündüğün her şeyi yaz. Düzenlemeyi bana bırak."
            placeholderTextColor={colors.placeholder}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Not metni"
          />

          {isTooLongForAi(text) && (
            <Text style={styles.tooLong} accessibilityLiveRegion="polite">
              Bu metin yapay zekâyla ayrılamayacak kadar uzun ({text.length} / {MAX_AI_TEXT_LENGTH}{' '}
              karakter). Ayrılması için iki parça halinde kaydet.
            </Text>
          )}

          <VoiceInputButton onText={handleDictation} disabled={saving} />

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
            <Text style={[styles.buttonText, saveDisabled && styles.buttonTextDisabled]}>
              {saving ? 'Kaydediliyor…' : 'Kaydet'}
            </Text>
          </Pressable>

          {feedbackText !== null && (
            <Text
              style={[styles.feedback, feedback?.kind === 'error' && styles.feedbackError]}
              accessibilityLiveRegion="polite"
            >
              {feedbackText}
            </Text>
          )}
          {lastMessage !== null && (
            <Text
              style={[styles.outcome, lastMessage.kind === 'error' && styles.outcomeError]}
              accessibilityLiveRegion="polite"
            >
              {lastMessage.text}
            </Text>
          )}

          {newNoteKey !== '' && newNotes.data.length > 0 && (
            <Section title={savedNoteId !== null ? 'Not olarak kaydedildi' : 'Az önce eklenenler'}>
              <NoteList
                notes={newNotes.data}
                compact
                showCategory
                emptyMessage=""
                onChanged={newNotes.reload}
              />
            </Section>
          )}

          {!showGettingStarted && onboarding.data?.hasNote === true && <Hint id="sorted" />}

          {failed.data.length > 0 && (
            <Section title="İşlenemedi">
              <FailedInputList
                inputs={failed.data}
                onChanged={handleFailedChanged}
                onSavedAsNote={handleSavedAsNote}
              />
            </Section>
          )}

          {showPending && (
            <Section title="Bekleyenler">
              {pending.status === 'error' ? (
                <Text style={styles.loadError}>Bekleyen girişler yüklenemedi.</Text>
              ) : (
                <PendingInputList
                  inputs={pending.data}
                  processingId={processingId}
                  offline={offline}
                  blocked={blocked}
                  processorLabel={label}
                  onDelete={handleDelete}
                />
              )}
            </Section>
          )}

          <TodayPanel tasks={openTasks.data} today={today} onChanged={reloadOpenTasks} />

          <PinnedNotes notes={pinned.data} onChanged={pinned.reload} />

          {resurfaced.data !== null && (
            <ResurfaceCard item={resurfaced.data} onHideToday={handleHideResurfaced} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: spacing.xl - 4,
    paddingBottom: spacing.xxl + 8,
  },
  badge: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md - 2,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.warningSoft,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.warning,
  },
  badgeText: {
    fontSize: font.caption,
    fontWeight: '600',
    color: colors.warning,
  },
  blocked: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  blockedText: {
    fontSize: font.small,
    lineHeight: 20,
    color: colors.text,
  },
  tooLong: {
    marginTop: spacing.sm,
    fontSize: font.caption,
    lineHeight: 18,
    color: colors.warning,
  },
  input: {
    marginTop: spacing.lg,
    minHeight: 150,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    fontSize: font.body + 1,
    lineHeight: 24,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  button: {
    marginTop: spacing.md,
    minHeight: MIN_TOUCH + 8,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  buttonDisabled: {
    backgroundColor: colors.accentDisabled,
  },
  buttonPressed: {
    backgroundColor: colors.accentPressed,
  },
  buttonText: {
    color: colors.onAccent,
    fontSize: font.body + 1,
    fontWeight: '700',
  },
  buttonTextDisabled: {
    color: colors.onAccentDisabled,
  },
  feedback: {
    marginTop: spacing.sm + 2,
    fontSize: font.small + 1,
    fontWeight: '600',
    color: colors.success,
  },
  feedbackError: {
    color: colors.danger,
  },
  outcome: {
    marginTop: spacing.xs,
    fontSize: font.caption,
    color: colors.textMuted,
  },
  outcomeError: {
    color: colors.danger,
  },
  loadError: {
    fontSize: font.small,
    color: colors.danger,
  },
});
