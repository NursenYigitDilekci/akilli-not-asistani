import { Pressable, StyleSheet, Text, View } from "react-native";

import {
  font,
  MIN_TOUCH,
  type Palette,
  radius,
  spacing,
  useThemedStyles,
} from "../ui/theme";
import { useDictation } from "../voice/useDictation";

/**
 * Yazı alanının altındaki «Sesle yaz» düğmesi (BL-01). Söylenen metin alana eklenir; kaydetmek
 * yine kullanıcının elindedir. Expo Go'da yerel modül olmadığından klavye dikte ipucu gösterilir.
 */
export function VoiceInputButton({
  onText,
  disabled = false,
}: {
  onText: (text: string) => void;
  disabled?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const dictation = useDictation(onText);

  if (!dictation.supported) {
    return (
      <Text style={styles.hint}>
        İpucu: Sesle yazmak için klavyedeki mikrofon tuşunu kullanabilirsin.
      </Text>
    );
  }

  const label = dictation.listening ? "Bitir" : "Sesle yaz";
  return (
    <View>
      <Pressable
        onPress={() =>
          dictation.listening ? dictation.stop() : void dictation.start()
        }
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={
          dictation.listening ? "Dinlemeyi bitir" : "Sesle yaz"
        }
        accessibilityHint="Konuştuğun metin yazı alanına eklenir"
        accessibilityState={{ disabled, busy: dictation.listening }}
        style={({ pressed }) => [
          styles.button,
          dictation.listening && styles.listening,
          disabled && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Text
          style={[styles.label, dictation.listening && styles.listeningLabel]}
        >
          {dictation.listening ? "■ " : "🎤 "}
          {label}
        </Text>
      </Pressable>
      {dictation.listening && (
        <Text style={styles.partial} accessibilityLiveRegion="polite">
          {dictation.partial !== "" ? dictation.partial : "Dinliyorum…"}
        </Text>
      )}
      {dictation.error !== null && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {dictation.error}
        </Text>
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    button: {
      marginTop: spacing.md,
      minHeight: MIN_TOUCH,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md - 2,
      borderWidth: 1,
      borderColor: colors.accent,
      alignItems: "center",
      justifyContent: "center",
    },
    listening: {
      backgroundColor: colors.accent,
    },
    disabled: {
      opacity: 0.5,
    },
    pressed: {
      opacity: 0.8,
    },
    label: {
      fontSize: font.body,
      fontWeight: "600",
      color: colors.accent,
    },
    listeningLabel: {
      color: colors.onAccent,
    },
    partial: {
      marginTop: spacing.sm,
      fontSize: font.caption,
      color: colors.textMuted,
      fontStyle: "italic",
    },
    error: {
      marginTop: spacing.sm,
      fontSize: font.caption,
      color: colors.danger,
    },
    hint: {
      marginTop: spacing.sm,
      fontSize: font.caption,
      color: colors.textMuted,
    },
  });
