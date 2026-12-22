import { Pressable, StyleSheet, Text, View } from 'react-native';

import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

export type ChoiceOption<T extends string | number> = { value: T; label: string };

/** Hap biçiminde tek seçimli düğme grubu (ayarlar için). */
export function ChoiceGroup<T extends string | number>({
  options,
  selected,
  disabled = false,
  onSelect,
}: {
  options: readonly ChoiceOption<T>[];
  selected: T | null;
  disabled?: boolean;
  onSelect: (value: T) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {options.map((option) => {
        const isSelected = option.value === selected;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onSelect(option.value)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected, disabled }}
            style={({ pressed }) => [
              styles.choice,
              isSelected && styles.choiceSelected,
              pressed && styles.dimmed,
            ]}
          >
            <Text style={[styles.choiceText, isSelected && styles.choiceTextSelected]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Ayar kutusu: başlık, açıklama ve içerik. */
export function SettingBox({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{title}</Text>
      {hint !== undefined && <Text style={styles.hint}>{hint}</Text>}
      {children}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    box: {
      marginTop: spacing.lg,
      padding: spacing.lg,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    title: {
      fontSize: font.body,
      fontWeight: '600',
      color: colors.text,
    },
    hint: {
      marginTop: 2,
      fontSize: font.caption,
      lineHeight: 18,
      color: colors.textMuted,
    },
    row: {
      marginTop: spacing.md,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    choice: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    choiceSelected: {
      borderColor: colors.accent,
      backgroundColor: colors.successSoft,
    },
    choiceText: {
      fontSize: font.small,
      color: colors.text,
    },
    choiceTextSelected: {
      color: colors.accent,
      fontWeight: '700',
    },
  });
