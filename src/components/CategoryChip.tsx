import { Pressable, StyleSheet, Text } from 'react-native';

import { categoryColor } from '../ui/categoryColor';
import {
  font,
  type Palette,
  radius,
  spacing,
  useColorSchemeName,
  useThemedStyles,
} from '../ui/theme';

type Props = {
  /** Kategorinin paletteki renk sırası (ADR-027). */
  colorIndex: number;
  name: string;
  isInbox?: boolean;
  /** Verilirse adın yanında not sayısı gösterilir. */
  count?: number;
  /** Verilirse çip dokunulabilir olur. */
  onPress?: () => void;
  size?: 'md' | 'sm';
};

/** Kategorinin sabit renkli etiketi (ADR-017). Ana ekranda, not kartlarında ve kategori başlığında. */
export function CategoryChip({ colorIndex, name, isInbox = false, count, onPress, size = 'md' }: Props) {
  const styles = useThemedStyles(makeStyles);
  const scheme = useColorSchemeName();
  const color = categoryColor(colorIndex, isInbox, scheme);
  const label = count === undefined ? name : `${name} · ${count}`;
  const small = size === 'sm';

  return (
    <Pressable
      onPress={onPress}
      disabled={onPress === undefined}
      accessibilityRole={onPress === undefined ? 'text' : 'button'}
      accessibilityLabel={count === undefined ? name : `${name}, ${count} not`}
      accessibilityHint={onPress === undefined ? undefined : 'Kategorinin notlarını açar'}
      style={({ pressed }) => [
        styles.chip,
        small && styles.chipSmall,
        { backgroundColor: color.background },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.text, small && styles.textSmall, { color: color.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    maxWidth: 220,
  },
  chipSmall: {
    minHeight: 0,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  pressed: {
    opacity: 0.7,
  },
  text: {
    fontSize: font.small,
    fontWeight: '600',
  },
  textSmall: {
    fontSize: font.caption - 1,
  },
});
