import { randomUUID } from "expo-crypto";
import * as Haptics from "expo-haptics";
import { Link, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CategoryChip } from "../components/CategoryChip";
import { FailedInputList } from "../components/FailedInputList";
import { NoteList } from "../components/NoteList";
import { PendingInputList } from "../components/PendingInputList";
import { ResurfaceCard } from "../components/ResurfaceCard";
import { Section } from "../components/Section";
import { VoiceInputButton } from "../components/VoiceInputButton";
import { listCategories } from "../data/categoryRepository";
import { useDatabase } from "../data/DatabaseProvider";
import {
  createPendingInput,
  deleteOpenInput,
  listFailedInputs,
  listPendingInputs,
} from "../data/noteInputRepository";
import {
  getResurfacedNote,
  listOpenTasks,
  listRecentNotes,
  type ResurfacedNote,
} from "../data/noteRepository";
import { setSetting } from "../data/settingsRepository";
import type { Category } from "../domain/category";
import { localDateKey } from "../domain/localDate";
import type { Note } from "../domain/note";
import { isBlankNoteText, type NoteInput } from "../domain/noteInput";
import { RESURFACE_HIDDEN_ON_KEY } from "../domain/resurface";
import { useLocalQuery } from "../hooks/useLocalQuery";
import { appendDictation } from "../voice/dictation";
import {
  blockedAction,
  blockedMessage,
  outcomeMessage,
  processorLabel,
  type RemoteEngine,
} from "../processing/outcomeMessage";
import type { ProcessorKind } from "../processing/processor";
import { useProcessing } from "../processing/ProcessingProvider";
import {
  font,
  MIN_TOUCH,
  type Palette,
  radius,
  spacing,
  useColors,
  useThemedStyles,
} from "../ui/theme";

type Feedback = { kind: "success" | "error"; message: string };

const loadResurfaced = (db: Parameters<typeof getResurfacedNote>[0]) =>
  getResurfacedNote(db, new Date());

/** Uyarı metni: işlemenin nerede ve neyle yapıldığını dürüstçe söyler (mock AI gibi sunulmaz). */
function processingNotice(
  kind: ProcessorKind,
  engine: RemoteEngine | null,
): string {
  if (kind === "mock") {
    return "Geliştirme önizlemesi: kategorilere ayırma kural tabanlı bir simülasyondur, gerçek yapay zekâ değildir. Veriler yalnız bu cihazda kalır.";
  }
  const engineText =
    engine === "claude"
      ? "Claude yapay zekâsı kullanılıyor"
      : engine === "mock"
        ? "sunucu şu an simülasyon modunda; gerçek yapay zekâ değildir"
        : "işleme motoru ilk işlemde gösterilir";
  return `Kategorilere ayırma güvenli sunucuda yapılır (${engineText}). Notlar cihazda kalır; işleme için yalnız giriş metni ve kategori adları gönderilir.`;
}

/** Kısa durum rozeti metni; simülasyon her zaman açıkça «simülasyon» der (ADR-014, ADR-017). */
function badgeText(kind: ProcessorKind, engine: RemoteEngine | null): string {
  if (kind === "mock") {
    return "Simülasyon";
  }
  switch (engine) {
    case "claude":
      return "Claude ile ayrılıyor";
    case "mock":
      return "Sunucu simülasyonu";
    case null:
      return "Güvenli sunucu";
  }
}

/** Titreşim desteklenmezse sessizce yok sayılır; kayıt akışını asla bozmaz. */
function tapFeedback(kind: "success" | "error") {
  const type =
    kind === "success"
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Error;
  Haptics.notificationAsync(type).catch(() => undefined);
}

/**
 * Ana ekran — yazmaya odaklı, ADHD dostu düzen (ADR-017). Kaydet, girişi cihazda kalıcı
 * «bekleyen giriş» olarak saklar (FR-02, FR-04); işleme arka planda başlar ve kullanıcı yeni giriş
 * yazabilir (ADR-004, AC-17). İşlemci: backend yoksa kural tabanlı mock, rozette «Simülasyon»
 * (ADR-014); aksi halde güvenli sunucu, motor rozette belirtilir (ADR-016). Girişsizken girişler
 * bekler (D-09). İşlenemeyen girişler ayrı «İşlenemedi» kartlarında görünür (D-04, D-11).
 * Bekleyen ve İşlenemedi bölümleri yalnız doluyken görünür; kategori yönetimi `/categories`'te.
 */
export function HomeScreen() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const db = useDatabase();
  const pending = useLocalQuery<NoteInput[]>(listPendingInputs, []);
  const failed = useLocalQuery<NoteInput[]>(listFailedInputs, []);
  const categories = useLocalQuery<Category[]>(listCategories, []);
  const recentNotes = useLocalQuery<Note[]>(listRecentNotes, []);
  const resurfaced = useLocalQuery<ResurfacedNote | null>(loadResurfaced, null);
  const openTasks = useLocalQuery<Note[]>(listOpenTasks, []);
  const reloadOpenTasks = openTasks.reload;
  const reloadResurfaced = resurfaced.reload;
  const reloadPending = pending.reload;
  const reloadFailed = failed.reload;
  const reloadCategories = categories.reload;
  const reloadRecentNotes = recentNotes.reload;
  const processing = useProcessing();
  const { run: runProcessing } = processing;
  const { engine } = processing;
  const {
    processorKind,
    processingId,
    offline,
    blocked,
    lastOutcome,
    version,
  } = processing.state;
  const label = processorLabel(processorKind, engine);
  const lastMessage = outcomeMessage(lastOutcome, label);
  const [showNotice, setShowNotice] = useState(false);
  const isSimulation = processorKind === "mock" || engine === "mock";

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
    void Promise.all([
      reloadPending(),
      reloadFailed(),
      reloadCategories(),
      reloadRecentNotes(),
      reloadOpenTasks(),
    ]);
  }, [
    version,
    reloadPending,
    reloadFailed,
    reloadCategories,
    reloadRecentNotes,
    reloadOpenTasks,
  ]);

  // Bir görev tamamlanınca/yeniden açılınca ilgili listeler.
  const handleNotesChanged = useCallback(() => {
    void Promise.all([
      reloadOpenTasks(),
      reloadRecentNotes(),
      reloadResurfaced(),
      reloadCategories(),
    ]);
  }, [reloadOpenTasks, reloadRecentNotes, reloadResurfaced, reloadCategories]);

  // «İşlenemedi» kartında bir işlemden sonra: listeleri yenile, tekrar denemeyi başlat.
  async function handleFailedChanged() {
    await Promise.all([
      reloadPending(),
      reloadFailed(),
      reloadRecentNotes(),
      reloadCategories(),
    ]);
    runProcessing();
  }

  const [text, setText] = useState("");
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

  // Sesle yazılan metin alana eklenir (BL-01); kaydetmek kullanıcının elindedir.
  const handleDictation = useCallback((spoken: string) => {
    setText((current) => appendDictation(current, spoken));
    setFeedback(null);
    inputIdRef.current = null;
  }, []);

  async function handleSave() {
    if (savingRef.current || isBlankNoteText(text)) {
      return;
    }
    savingRef.current = true;
    setSaving(true);

    const id = inputIdRef.current ?? randomUUID();
    inputIdRef.current = id;

    try {
      await createPendingInput(db, {
        id,
        rawText: text,
        createdAt: new Date().toISOString(),
      });
    } catch {
      // Metin alanda kalır; kullanıcı tekrar deneyebilir (AC-16).
      setFeedback({
        kind: "error",
        message: "Kaydedilemedi. Metniniz duruyor; tekrar deneyin.",
      });
      tapFeedback("error");
      savingRef.current = false;
      setSaving(false);
      return;
    }

    inputIdRef.current = null;
    setText("");
    setFeedback({
      kind: "success",
      message: "Kaydedildi ✓  Kategorilere ayrılıyor.",
    });
    tapFeedback("success");
    savingRef.current = false;
    setSaving(false);
    await reloadPending();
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
    Alert.alert("Girişi sil", "Bu bekleyen giriş kalıcı olarak silinecek.", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteOpenInput(db, input.id);
          } catch {
            Alert.alert(
              "Silinemedi",
              "Giriş silinemedi. Lütfen tekrar deneyin.",
            );
          }
          await reloadPending();
        },
      },
    ]);
  }

  const showPending = pending.status === "error" || pending.data.length > 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.titleRow}>
            <Text style={styles.appTitle} accessibilityRole="header">
              Aklında ne var?
            </Text>
            <View style={styles.headerLinks}>
              <Link
                href="/search"
                style={styles.headerLink}
                accessibilityRole="link"
                accessibilityLabel="Notlarda ara"
              >
                Ara
              </Link>
              <Link
                href="/settings"
                style={styles.headerLink}
                accessibilityRole="link"
              >
                Ayarlar
              </Link>
            </View>
          </View>

          <Pressable
            onPress={() => setShowNotice((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showNotice }}
            accessibilityHint="İşlemenin nasıl yapıldığını gösterir"
            style={[styles.badge, isSimulation && styles.badgeSimulation]}
            hitSlop={8}
          >
            <View
              style={[
                styles.badgeDot,
                isSimulation && styles.badgeDotSimulation,
              ]}
            />
            <Text
              style={[
                styles.badgeText,
                isSimulation && styles.badgeTextSimulation,
              ]}
            >
              {badgeText(processorKind, engine)} ⓘ
            </Text>
          </Pressable>
          {showNotice && (
            <Text style={styles.noticeText}>
              {processingNotice(processorKind, engine)}
            </Text>
          )}

          {blocked !== null && pending.data.length > 0 && (
            <View style={styles.blocked}>
              <Text style={styles.blockedText}>{blockedMessage(blocked)}</Text>
              {blockedAction(blocked) !== null && (
                <Link
                  href={blockedAction(blocked)?.href ?? "/account"}
                  style={styles.headerLink}
                  accessibilityRole="link"
                >
                  {blockedAction(blocked)?.label}
                </Link>
              )}
            </View>
          )}

          <TextInput
            style={styles.input}
            value={text}
            onChangeText={handleChangeText}
            editable={!saving}
            autoFocus
            placeholder="Düşündüğün her şeyi yaz. Ayırmayı bana bırak."
            placeholderTextColor={colors.placeholder}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Not metni"
          />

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
            <Text style={styles.buttonText}>
              {saving ? "Kaydediliyor…" : "Kaydet"}
            </Text>
          </Pressable>

          {feedback !== null && (
            <Text
              style={[
                styles.feedback,
                feedback.kind === "error" && styles.feedbackError,
              ]}
              accessibilityLiveRegion="polite"
            >
              {feedback.message}
            </Text>
          )}
          {lastMessage !== null && (
            <Text
              style={[
                styles.outcome,
                lastMessage.kind === "error" && styles.outcomeError,
              ]}
              accessibilityLiveRegion="polite"
            >
              {lastMessage.text}
            </Text>
          )}

          {failed.data.length > 0 && (
            <Section title="İşlenemedi">
              <FailedInputList
                inputs={failed.data}
                onChanged={handleFailedChanged}
              />
            </Section>
          )}

          {showPending && (
            <Section title="Bekleyenler">
              {pending.status === "error" ? (
                <Text style={styles.loadError}>
                  Bekleyen girişler yüklenemedi.
                </Text>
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

          {openTasks.data.length > 0 && (
            <Section title="Yapılacaklar">
              <NoteList
                notes={openTasks.data}
                showCategory
                emptyMessage=""
                onChanged={handleNotesChanged}
              />
            </Section>
          )}

          <Section
            title="Kategoriler"
            action={{
              label: "Düzenle",
              onPress: () => router.push("/categories"),
            }}
          >
            {categories.status === "error" ? (
              <Text style={styles.loadError}>Kategoriler yüklenemedi.</Text>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
                keyboardShouldPersistTaps="handled"
              >
                {categories.data.map((category) => (
                  <CategoryChip
                    key={category.id}
                    categoryId={category.id}
                    name={category.name}
                    isInbox={category.isInbox}
                    count={category.noteCount}
                    onPress={() =>
                      router.push({
                        pathname: "/category/[id]",
                        params: { id: category.id },
                      })
                    }
                  />
                ))}
              </ScrollView>
            )}
          </Section>

          {resurfaced.data !== null && (
            <ResurfaceCard
              item={resurfaced.data}
              onHideToday={handleHideResurfaced}
            />
          )}

          <Section title="Son notlar">
            {recentNotes.status === "error" ? (
              <Text style={styles.loadError}>Notlar yüklenemedi.</Text>
            ) : (
              <NoteList
                notes={recentNotes.data}
                showCategory
                emptyMessage="Henüz not yok. Yazdıkların kategorilere ayrılınca burada görünür."
                onChanged={handleNotesChanged}
              />
            )}
          </Section>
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
    titleRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    appTitle: {
      flexShrink: 1,
      fontSize: font.title,
      fontWeight: "700",
      color: colors.text,
    },
    headerLinks: {
      flexDirection: "row",
      alignItems: "center",
    },
    headerLink: {
      marginLeft: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: font.small + 1,
      fontWeight: "600",
      color: colors.accent,
    },
    badge: {
      marginTop: spacing.sm,
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: spacing.md - 2,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: colors.successSoft,
    },
    badgeSimulation: {
      backgroundColor: colors.warningSoft,
    },
    badgeDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.success,
    },
    badgeDotSimulation: {
      backgroundColor: colors.warning,
    },
    badgeText: {
      fontSize: font.caption,
      fontWeight: "600",
      color: colors.success,
    },
    badgeTextSimulation: {
      color: colors.warning,
    },
    noticeText: {
      marginTop: spacing.sm,
      fontSize: font.caption,
      lineHeight: 18,
      color: colors.textMuted,
    },
    blocked: {
      marginTop: spacing.md,
      padding: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.dangerSoft,
    },
    blockedText: {
      fontSize: font.caption,
      color: colors.danger,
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
      alignItems: "center",
      justifyContent: "center",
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
      fontWeight: "700",
    },
    feedback: {
      marginTop: spacing.sm + 2,
      fontSize: font.small + 1,
      fontWeight: "600",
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
    chipRow: {
      gap: spacing.sm,
      paddingRight: spacing.lg,
    },
  });
