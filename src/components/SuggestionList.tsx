import { randomUUID } from 'expo-crypto';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import {
  acceptCategorySuggestion,
  type CategorySuggestion,
  dismissCategorySuggestion,
} from '../data/suggestionRepository';
import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

type Props = {
  suggestions: readonly CategorySuggestion[];
  /** Kabul veya yok saymadan sonra listeleri yenilemek için. */
  onChanged: () => void | Promise<void>;
};

/**
 * AI kategori önerileri (BL-07), Gelen Kutusu'nda. AI kategori oluşturmaz: kart yalnız önerir;
 * kategori kullanıcı «Oluştur ve taşı» derse oluşur. Bu adda kategori varsa «Taşı» denir.
 * Aynı anda tek işlem; veritabanı da yalnız hâlâ Gelen Kutusu'ndaki notları taşır.
 */
export function SuggestionList({ suggestions, onChanged }: Props) {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);

  async function runExclusive(task: () => Promise<void>) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      await task();
    } catch {
      Alert.alert('İşlem yapılamadı', 'Lütfen tekrar dene.');
    } finally {
      busyRef.current = false;
      setBusy(false);
      await onChanged();
    }
  }

  function accept(suggestion: CategorySuggestion) {
    void runExclusive(async () => {
      const result = await acceptCategorySuggestion(db, {
        name: suggestion.name,
        noteIds: suggestion.noteIds,
        newCategoryId: randomUUID(),
        now: new Date().toISOString(),
      });
      if (!result.ok) {
        Alert.alert('Kategori oluşturulamadı', 'Bu ad kullanılamaz.');
      }
    });
  }

  function dismiss(suggestion: CategorySuggestion) {
    void runExclusive(async () => {
      await dismissCategorySuggestion(db, suggestion.noteIds);
    });
  }

  return (
    <View style={styles.list}>
      {suggestions.map((suggestion) => {
        const count = suggestion.noteIds.length;
        const exists = suggestion.existingCategoryId !== null;
        return (
          <View key={suggestion.key} style={styles.card}>
            <Text style={styles.badge}>AI önerisi</Text>
            <Text style={styles.text}>
              {exists
                ? `${count} not «${suggestion.name}» kategorisine uygun görünüyor.`
                : `${count} not için yeni kategori: «${suggestion.name}»`}
            </Text>
            <View style={styles.actions}>
              <Pressable
                onPress={() => accept(suggestion)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                accessibilityLabel={
                  exists
                    ? `${count} notu ${suggestion.name} kategorisine taşı`
                    : `${suggestion.name} kategorisini oluştur ve ${count} notu taşı`
                }
                style={({ pressed }) => [
                  styles.primary,
                  pressed && styles.primaryPressed,
                  busy && styles.disabled,
                ]}
              >
                <Text style={styles.primaryText}>{exists ? 'Taşı' : 'Oluştur ve taşı'}</Text>
              </Pressable>
              <Pressable
                onPress={() => dismiss(suggestion)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                accessibilityHint="Notlar Gelen Kutusu'nda kalır; öneri bir daha gösterilmez"
                hitSlop={6}
                style={({ pressed }) => [styles.secondary, pressed && styles.dimmed]}
              >
                <Text style={[styles.secondaryText, busy && styles.disabled]}>Yoksay</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    list: {
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    card: {
      borderRadius: radius.md,
      backgroundColor: colors.successSoft,
      padding: spacing.md + 2,
    },
    badge: {
      fontSize: font.caption,
      fontWeight: '700',
      color: colors.success,
      marginBottom: spacing.xs,
    },
    text: {
      fontSize: font.body - 1,
      color: colors.text,
      lineHeight: 21,
    },
    actions: {
      marginTop: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    primary: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md,
      backgroundColor: colors.accent,
    },
    primaryPressed: {
      backgroundColor: colors.accentPressed,
    },
    primaryText: {
      color: colors.onAccent,
      fontSize: font.body - 1,
      fontWeight: '700',
    },
    secondary: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
    },
    secondaryText: {
      color: colors.accent,
      fontSize: font.body - 1,
      fontWeight: '600',
    },
    disabled: {
      opacity: 0.5,
    },
  });
