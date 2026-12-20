import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, font, spacing } from '../ui/theme';

type SectionProps = {
  title: string;
  children: ReactNode;
  /** Başlığın sağında isteğe bağlı küçük bağlantı (ör. «Düzenle»). */
  action?: { label: string; onPress: () => void };
};

/** Başlıklı, sade içerik bloğu. */
export function Section({ title, children, action }: SectionProps) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {action !== undefined && (
          <Pressable onPress={action.onPress} accessibilityRole="button" hitSlop={12}>
            <Text style={styles.action}>{action.label}</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

type EmptyStateProps = {
  message: string;
};

/** Listede gösterilecek veri yokken kullanılan açıklama metni. */
export function EmptyState({ message }: EmptyStateProps) {
  return <Text style={styles.empty}>{message}</Text>;
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xl + 4,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm + 2,
  },
  title: {
    fontSize: font.heading,
    fontWeight: '700',
    color: colors.text,
  },
  action: {
    fontSize: font.small,
    fontWeight: '600',
    color: colors.accent,
  },
  empty: {
    fontSize: font.small + 1,
    color: colors.textMuted,
    lineHeight: 21,
  },
});
