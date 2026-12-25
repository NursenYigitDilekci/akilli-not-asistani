import { StyleSheet, Switch, Text, View } from 'react-native';

import { font, MIN_TOUCH, type Palette, radius, spacing, useColors, useThemedStyles } from '../ui/theme';

/** Not ekranındaki «Öne çıkar» anahtarı (BL-28, ADR-033). */
export function PinSetting({
  pinned,
  onChange,
}: {
  pinned: boolean;
  onChange: (pinned: boolean) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        <Text style={styles.title}>Öne çıkar</Text>
        <Text style={styles.hint}>Not, Yaz ekranında hep görünür.</Text>
      </View>
      <Switch
        value={pinned}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.border }}
        accessibilityLabel="Öne çıkar"
      />
    </View>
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
      gap: spacing.md,
    },
    texts: {
      flex: 1,
    },
    title: {
      fontSize: font.body,
      fontWeight: '600',
      color: colors.text,
    },
    hint: {
      marginTop: 2,
      fontSize: font.caption,
      color: colors.textMuted,
    },
  });
