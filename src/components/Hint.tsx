import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SqlExecutor } from '../data/database';
import { useDatabase } from '../data/DatabaseProvider';
import { isHintSeen, markHintSeen } from '../data/onboardingRepository';
import { HINTS, type HintId } from '../domain/onboarding';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

/** Yerinde, tek seferlik ipucu (ADR-030): «Anladım» denince bir daha görünmez. */
export function Hint({ id }: { id: HintId }) {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const load = useCallback((exec: SqlExecutor) => isHintSeen(exec, id), [id]);
  // Okunana kadar «görüldü» sayılır; ipucu yanıp sönmez.
  const seen = useLocalQuery<boolean>(load, true);
  const [dismissed, setDismissed] = useState(false);

  if (seen.data || dismissed) {
    return null;
  }

  function dismiss() {
    setDismissed(true);
    // Yazılamazsa ipucu sonraki açılışta bir kez daha görünür; veri kaybı yok.
    markHintSeen(db, id).catch(() => undefined);
  }

  return (
    <View style={styles.box}>
      <Text style={styles.text}>{HINTS[id]}</Text>
      <Pressable
        onPress={dismiss}
        accessibilityRole="button"
        accessibilityHint="Bu ipucunu bir daha göstermez"
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.buttonText}>Anladım</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    box: {
      marginVertical: spacing.md,
      paddingTop: spacing.md,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
    },
    text: {
      fontSize: font.small,
      lineHeight: 21,
      color: colors.text,
    },
    button: {
      minHeight: MIN_TOUCH,
      alignSelf: 'flex-end',
      justifyContent: 'center',
      paddingLeft: spacing.lg,
    },
    buttonText: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.accent,
    },
    pressed: {
      opacity: 0.6,
    },
  });
