import { Pressable, StyleSheet, Text } from 'react-native';

import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** `primary`: dolu vurgu rengi; `secondary`: çerçeveli; `danger`: yıkıcı işlem. */
  variant?: 'primary' | 'secondary' | 'danger';
  accessibilityHint?: string;
};

/** Ortak düğme: en az 44 pt dokunma hedefi, devre dışı ve basılı durumları (ADR-017). */
export function Button({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
  accessibilityHint,
}: ButtonProps) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'danger' && styles.danger,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.label,
          variant === 'primary' && styles.primaryLabel,
          variant === 'secondary' && styles.secondaryLabel,
          variant === 'danger' && styles.dangerLabel,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Kısa bilgi veya hata metni; ekran okuyucuya duyurulur. */
export function FeedbackText({ kind, text }: { kind: 'info' | 'error'; text: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Text
      style={[styles.feedback, kind === 'error' && styles.feedbackError]}
      accessibilityLiveRegion="polite"
    >
      {text}
    </Text>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    base: {
      marginTop: spacing.md,
      minHeight: MIN_TOUCH,
      paddingVertical: spacing.md - 2,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md - 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primary: {
      backgroundColor: colors.accent,
    },
    secondary: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    danger: {
      borderWidth: 1,
      borderColor: colors.danger,
      backgroundColor: colors.surface,
    },
    disabled: {
      opacity: 0.5,
    },
    pressed: {
      opacity: 0.8,
    },
    label: {
      fontSize: font.body,
      fontWeight: '600',
    },
    primaryLabel: {
      color: colors.onAccent,
    },
    secondaryLabel: {
      color: colors.accent,
    },
    dangerLabel: {
      color: colors.danger,
    },
    feedback: {
      marginTop: spacing.md,
      fontSize: font.small,
      color: colors.success,
    },
    feedbackError: {
      color: colors.danger,
    },
  });
