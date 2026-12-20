import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PRIVACY_POLICY, PRIVACY_POLICY_UPDATED } from '../domain/privacyPolicy';
import { font, type Palette, spacing, useThemedStyles } from '../ui/theme';

/** Uygulama içi gizlilik politikası (mağaza gereksinimi; BL-12). */
export function PrivacyScreen() {
  const styles = useThemedStyles(makeStyles);
  return (
    <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
      <Text style={styles.updated}>Son güncelleme: {PRIVACY_POLICY_UPDATED}</Text>
      {PRIVACY_POLICY.map((section) => (
        <View key={section.title}>
          <Text style={styles.heading} accessibilityRole="header">
            {section.title}
          </Text>
          {section.paragraphs.map((paragraph) => (
            <Text key={paragraph} style={styles.paragraph}>
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      padding: spacing.xl - 4,
      paddingBottom: spacing.xxl,
    },
    updated: {
      fontSize: font.caption,
      color: colors.textMuted,
    },
    heading: {
      marginTop: spacing.lg,
      fontSize: font.heading,
      fontWeight: '700',
      color: colors.text,
    },
    paragraph: {
      marginTop: spacing.sm,
      fontSize: font.small,
      lineHeight: 21,
      color: colors.text,
    },
  });
