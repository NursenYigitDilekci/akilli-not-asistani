import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

/**
 * Alttan açılan seçim paneli (BL-24, ADR-029). Dışına dokununca, «Kapat» ile veya Android geri
 * tuşuyla kapanır. Panel açıkken uyarı penceresi veya başka panel açılmaz; önce kapatılır.
 */
export function BottomSheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.container}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Paneli kapat"
        />
        <View
          style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}
          accessibilityViewIsModal
        >
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.close, pressed && styles.dimmed]}
            >
              <Text style={styles.closeText}>Kapat</Text>
            </Pressable>
          </View>
          <ScrollView bounces={false}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Paneldeki tek seçenek satırı. */
export function SheetOption({
  label,
  selected = false,
  danger = false,
  onPress,
}: {
  label: string;
  selected?: boolean;
  danger?: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
    >
      <Text
        style={[
          styles.optionText,
          selected && styles.optionSelected,
          danger && styles.optionDanger,
        ]}
      >
        {label}
      </Text>
      {selected && <Text style={styles.optionSelected}>✓</Text>}
    </Pressable>
  );
}

/** Paneldeki seçimi onaylayan düğme. */
export function SheetButton({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, pressed && styles.dimmed]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
    },
    sheet: {
      maxHeight: '85%',
      paddingTop: spacing.md,
      paddingHorizontal: spacing.lg,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      backgroundColor: colors.surface,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.xs,
    },
    title: {
      fontSize: font.heading,
      fontWeight: '700',
      color: colors.text,
    },
    close: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
    },
    closeText: {
      fontSize: font.body,
      fontWeight: '600',
      color: colors.accent,
    },
    dimmed: {
      opacity: 0.6,
    },
    option: {
      minHeight: MIN_TOUCH + 4,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingHorizontal: spacing.xs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    optionPressed: {
      backgroundColor: colors.surfaceMuted,
    },
    optionText: {
      flexShrink: 1,
      fontSize: font.body,
      color: colors.text,
    },
    optionSelected: {
      color: colors.accent,
      fontWeight: '700',
    },
    optionDanger: {
      color: colors.danger,
    },
    button: {
      marginTop: spacing.md,
      minHeight: MIN_TOUCH + 4,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    buttonText: {
      fontSize: font.body,
      fontWeight: '700',
      color: colors.onAccent,
    },
  });
