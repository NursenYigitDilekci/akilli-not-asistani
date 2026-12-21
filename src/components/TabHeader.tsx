import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { font, MIN_TOUCH, type Palette, spacing, useColors, useThemedStyles } from '../ui/theme';

/**
 * Sekme ekranlarının ortak başlığı (ADR-026): büyük başlık, sağda arama simgesi ve «Ayarlar».
 * Böylece her sekmede arama ve ayarlar aynı yerde durur.
 */
export function TabHeader({ title, children }: { title: string; children?: ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.links}>
        {children}
        <Link href="/search" asChild>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Notlarda ara"
            hitSlop={6}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
          >
            <Ionicons name="search" size={22} color={colors.accent} />
          </Pressable>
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
    iconButton: {
      width: MIN_TOUCH,
      height: MIN_TOUCH,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: 0.6,
    },
    link: {
      marginLeft: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: font.small + 1,
      fontWeight: '600',
      color: colors.accent,
    },
  });
