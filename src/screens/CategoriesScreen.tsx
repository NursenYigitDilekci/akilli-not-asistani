import { ScrollView, StyleSheet, Text } from 'react-native';

import { CategoryManager } from '../components/CategoryManager';
import { listCategories } from '../data/categoryRepository';
import type { Category } from '../domain/category';
import { useLocalQuery } from '../hooks/useLocalQuery';
import {
  font,
  type Palette,
  spacing,
  useThemedStyles,
} from '../ui/theme';

/**
 * Kategori yönetimi (FR-06): ana ekrandan ayrıldı, ana ekran yalnız yazmaya odaklansın (ADR-017).
 * Davranış CategoryManager'da aynen korunur.
 */
export function CategoriesScreen() {
  const styles = useThemedStyles(makeStyles);
  const categories = useLocalQuery<Category[]>(listCategories, []);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text style={styles.hint}>
        Yazdıkların yalnız buradaki kategorilere ayrılır. Hiçbirine uymayanlar Kategorisiz bölümüne gider.
      </Text>
      {categories.status === 'error' ? (
        <Text style={styles.error}>Kategoriler yüklenemedi.</Text>
      ) : (
        <CategoryManager
          categories={categories.data}
          onChanged={async () => {
            await categories.reload();
          }}
        />
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl - 4,
    paddingBottom: spacing.xxl + 8,
  },
  hint: {
    fontSize: font.small,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: spacing.md,
  },
  error: {
    fontSize: font.small,
    color: colors.danger,
  },
});
