import { StyleSheet, Text, View } from 'react-native';

import { useProcessing } from '../processing/ProcessingProvider';
import {
  isSimulation,
  processingNotice,
  processingStatusLabel,
} from '../processing/processingInfo';
import { font, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

/** Ayarlar → Hakkında: notların nerede ve neyle kategorilere ayrıldığı (ana ekrandan taşındı). */
export function ProcessingInfo() {
  const styles = useThemedStyles(makeStyles);
  const { engine, state } = useProcessing();
  const simulation = isSimulation(state.processorKind, engine);

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Text style={styles.title}>Kategorilere ayırma</Text>
        <View style={[styles.pill, simulation && styles.pillSimulation]}>
          <Text style={[styles.pillText, simulation && styles.pillTextSimulation]}>
            {processingStatusLabel(state.processorKind, engine)}
          </Text>
        </View>
      </View>
      <Text style={styles.notice}>{processingNotice(state.processorKind, engine)}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    box: {
      marginTop: spacing.sm,
      padding: spacing.lg,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    title: {
      flexShrink: 1,
      fontSize: font.body,
      fontWeight: '600',
      color: colors.text,
    },
    pill: {
      paddingHorizontal: spacing.md - 2,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.successSoft,
    },
    pillSimulation: {
      backgroundColor: colors.warningSoft,
    },
    pillText: {
      fontSize: font.caption,
      fontWeight: '600',
      color: colors.success,
    },
    pillTextSimulation: {
      color: colors.warning,
    },
    notice: {
      marginTop: spacing.sm,
      fontSize: font.caption,
      lineHeight: 18,
      color: colors.textMuted,
    },
  });
