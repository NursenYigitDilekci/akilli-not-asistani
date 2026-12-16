import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type SectionProps = {
  title: string;
  children: ReactNode;
};

/** Ana ekrandaki başlıklı, sade içerik bloğu. */
export function Section({ title, children }: SectionProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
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
    marginTop: 24,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 8,
  },
  empty: {
    fontSize: 15,
    color: '#6b7280',
    lineHeight: 21,
  },
});
