import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { HELP_GUIDE } from '../domain/helpGuide';
import { font, type Palette, spacing, useThemedStyles } from '../ui/theme';

/** Kısa kullanım anlatımı; «Başlarken» kartını gizleyen de buradan bulur (ADR-030). */
export function HelpScreen() {
  const styles = useThemedStyles(makeStyles);
  return (
    <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
      {HELP_GUIDE.map((section) => (
        <View key={section.title} style={styles.section}>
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
    section: {
      marginBottom: spacing.xl,
    },
    heading: {
      fontSize: font.heading,
      fontWeight: '700',
      color: colors.text,
    },
    paragraph: {
      marginTop: spacing.sm,
      fontSize: font.body,
      lineHeight: 23,
      color: colors.text,
    },
  });
