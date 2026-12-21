import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { font, type Palette, spacing, useThemedStyles } from '../ui/theme';

/**
 * Sekme ekranlarının ortak başlığı (ADR-026): büyük başlık, sağda «Ara» ve «Ayarlar». Böylece her
 * sekmede arama ve ayarlar aynı yerde durur.
 */
export function TabHeader({ title, children }: { title: string; children?: ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.links}>
        {children}
        <Link
          href="/search"
          style={styles.link}
          accessibilityRole="link"
          accessibilityLabel="Notlarda ara"
        >
          Ara
        </Link>
        <Link href="/settings" style={styles.link} accessibilityRole="link">
          Ayarlar
        </Link>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    title: {
      flexShrink: 1,
      fontSize: font.title,
      fontWeight: '700',
      color: colors.text,
    },
    links: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    link: {
      marginLeft: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: font.small + 1,
      fontWeight: '600',
      color: colors.accent,
    },
  });
