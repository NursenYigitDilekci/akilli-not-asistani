import { Pressable, StyleSheet, Text, View } from 'react-native';

import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

/** Bir ekran veya panel açan satır: başlık, durum metni ve ok. */
export function LinkRow({
  title,
  value,
  danger = false,
  onPress,
}: {
  title: string;
  value?: string;
  /** Durum metni dikkat istiyorsa (ör. geciken tarih) kırmızı. */
  danger?: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value === undefined ? title : `${title}: ${value}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        {value !== undefined && (
          <Text style={[styles.value, danger && styles.danger]}>{value}</Text>
        )}
      </View>
      <Text style={styles.chevron} importantForAccessibility="no">
        ›
      </Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      marginTop: spacing.md,
      minHeight: MIN_TOUCH + 12,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      flexDirection: 'row',
      alignItems: 'center',
    },
    pressed: {
      opacity: 0.8,
    },
    texts: {
      flex: 1,
    },
    title: {
      fontSize: font.body,
      fontWeight: '600',
      color: colors.text,
    },
    value: {
      marginTop: 2,
      fontSize: font.caption,
      color: colors.textMuted,
    },
    danger: {
      color: colors.danger,
    },
    chevron: {
      fontSize: 24,
      color: colors.textMuted,
      marginLeft: spacing.sm,
    },
  });
