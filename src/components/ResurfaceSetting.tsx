import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import { getSetting, setSetting } from '../data/settingsRepository';
import { RESURFACE_ENABLED_KEY } from '../domain/resurface';
import { font, type Palette, radius, spacing, useColors, useThemedStyles } from '../ui/theme';

/** «Eski notları hatırlat» anahtarı (BL-18). Varsayılan açık; değer cihazda saklanır. */
export function ResurfaceSetting() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const db = useDatabase();
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSetting(db, RESURFACE_ENABLED_KEY).then(
      (value) => !cancelled && setEnabled(value !== '0'),
      () => !cancelled && setEnabled(true),
    );
    return () => {
      cancelled = true;
    };
  }, [db]);

  const toggle = useCallback(
    async (value: boolean) => {
      setEnabled(value);
      try {
        await setSetting(db, RESURFACE_ENABLED_KEY, value ? '1' : '0');
      } catch {
        setEnabled(!value);
      }
    },
    [db],
  );

  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        <Text style={styles.title}>Eski notları hatırlat</Text>
        <Text style={styles.hint}>Ana ekranda her gün en az bir haftalık bir not gösterilir.</Text>
      </View>
      <Switch
        value={enabled ?? true}
        disabled={enabled === null}
        onValueChange={toggle}
        trackColor={{ true: colors.accent, false: colors.border }}
        accessibilityLabel="Eski notları hatırlat"
      />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      marginTop: spacing.xxl,
      padding: spacing.lg,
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
