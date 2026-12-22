import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { createCategory, deleteCategory, renameCategory } from '../data/categoryRepository';
import { useDatabase } from '../data/DatabaseProvider';
import { categoryErrorMessage, type Category } from '../domain/category';
import { categoryColor } from '../ui/categoryColor';
import {
  font,
  MIN_TOUCH,
  type Palette,
  radius,
  spacing,
  useColors,
  useColorSchemeName,
  useThemedStyles,
} from '../ui/theme';

type Props = {
  categories: readonly Category[];
  /** Kategori değişince listeyi (ve not sayılarını) yenilemek için. */
  onChanged: () => Promise<void>;
};

/**
 * Kategori listesi ve yönetimi (FR-06): oluştur, yeniden adlandır, sil.
 * Gelen Kutusu için düzenleme/silme sunulmaz (AC-13).
 */
export function CategoryManager({ categories, onChanged }: Props) {
  const styles = useThemedStyles(makeStyles);
  const scheme = useColorSchemeName();
  const colors = useColors();
  const db = useDatabase();

  const [newName, setNewName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  // Çift dokunmada ikinci işlemi anında engeller.
  const busyRef = useRef(false);

  async function runExclusive(task: () => Promise<void>) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    try {
      await task();
    } finally {
      busyRef.current = false;
    }
  }

  function handleCreate() {
    void runExclusive(async () => {
      try {
        const result = await createCategory(db, {
          id: randomUUID(),
          name: newName,
          createdAt: new Date().toISOString(),
        });
        if (!result.ok) {
          setCreateError(categoryErrorMessage(result.error));
          return;
        }
        setNewName('');
        setCreateError(null);
      } catch {
        setCreateError('Kategori kaydedilemedi. Tekrar deneyin.');
        return;
      }
      await onChanged();
    });
  }

  function startEdit(category: Category) {
    setEditingId(category.id);
    setEditName(category.name);
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditError(null);
  }

  function handleRename(id: string) {
    void runExclusive(async () => {
      try {
        const result = await renameCategory(db, id, editName);
        if (!result.ok) {
          setEditError(categoryErrorMessage(result.error));
          if (result.error === 'not_found') {
            await onChanged();
          }
          return;
        }
        setEditingId(null);
        setEditError(null);
      } catch {
        setEditError('Kaydedilemedi. Tekrar deneyin.');
        return;
      }
      await onChanged();
    });
  }

  function confirmDelete(category: Category) {
    const notesLine =
      category.noteCount > 0
        ? `İçindeki ${category.noteCount} not Gelen Kutusu'na taşınacak.`
        : 'Kategoride not yok.';
    Alert.alert('Kategoriyi sil', `«${category.name}» silinecek. ${notesLine}`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () =>
          void runExclusive(async () => {
            try {
              const result = await deleteCategory(db, category.id);
              if (!result.ok) {
                Alert.alert('Silinemedi', categoryErrorMessage(result.error));
              }
            } catch {
              Alert.alert('Silinemedi', 'Kategori silinemedi. Tekrar deneyin.');
            }
            await onChanged();
          }),
      },
    ]);
  }

  return (
    <View>
      <View style={styles.createCard}>
        <Text style={styles.createLabel}>Yeni kategori</Text>
        <View style={styles.createRow}>
          <TextInput
            style={[styles.input, styles.flex]}
            value={newName}
            onChangeText={(value) => {
              setNewName(value);
              setCreateError(null);
            }}
            placeholder="Örn. Market, İş, Fikirler"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Yeni kategori adı"
            returnKeyType="done"
            onSubmitEditing={handleCreate}
          />
          <Pressable
            onPress={handleCreate}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
          >
            <Text style={styles.primaryButtonText}>Ekle</Text>
          </Pressable>
        </View>
        {createError !== null && <Text style={styles.error}>{createError}</Text>}
      </View>

      <View style={styles.list}>
        {categories.map((category) => {
          const color = categoryColor(category.colorIndex, category.isInbox, scheme);
          const countText = `${category.noteCount} not`;

          if (editingId === category.id) {
            return (
              <View key={category.id} style={[styles.card, styles.cardEditing]}>
                <TextInput
                  style={styles.input}
                  value={editName}
                  onChangeText={(value) => {
                    setEditName(value);
                    setEditError(null);
                  }}
                  autoFocus
                  accessibilityLabel="Yeni kategori adı"
                  returnKeyType="done"
                  onSubmitEditing={() => handleRename(category.id)}
                />
                {editError !== null && <Text style={styles.error}>{editError}</Text>}
                <View style={styles.editActions}>
                  <Pressable
                    onPress={cancelEdit}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
                  >
                    <Text style={styles.pillText}>Vazgeç</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleRename(category.id)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.pill,
                      styles.pillPrimary,
                      pressed && styles.primaryButtonPressed,
                    ]}
                  >
                    <Text style={[styles.pillText, styles.pillPrimaryText]}>Kaydet</Text>
                  </Pressable>
                </View>
              </View>
            );
          }

          return (
            <View key={category.id} style={styles.card}>
              <Pressable
                style={({ pressed }) => [styles.cardMain, pressed && styles.cardMainPressed]}
                onPress={() =>
                  router.push({ pathname: '/category/[id]', params: { id: category.id } })
                }
                accessibilityRole="button"
                accessibilityLabel={`${category.name}, ${countText}`}
                accessibilityHint="Kategorinin notlarını açar"
              >
                <View style={[styles.swatch, { backgroundColor: color.background }]}>
                  <Text style={[styles.swatchText, { color: color.text }]}>
                    {category.name.trim().charAt(0).toLocaleUpperCase('tr-TR')}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.name} numberOfLines={1}>
                    {category.name}
                  </Text>
                  <Text style={styles.count}>
                    {category.isInbox ? `${countText} · eşleşmeyenler buraya gelir` : countText}
                  </Text>
                </View>
              </Pressable>
              {!category.isInbox && (
                <View style={styles.cardActions}>
                  <Pressable
                    onPress={() => startEdit(category)}
                    accessibilityRole="button"
                    accessibilityLabel={`${category.name} kategorisini yeniden adlandır`}
                    hitSlop={6}
                    style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
                  >
                    <Text style={styles.pillText}>Düzenle</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDelete(category)}
                    accessibilityRole="button"
                    accessibilityLabel={`${category.name} kategorisini sil`}
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.pill,
                      styles.pillDanger,
                      pressed && styles.pillPressed,
                    ]}
                  >
                    <Text style={[styles.pillText, styles.pillDangerText]}>Sil</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  flex: {
    flex: 1,
  },
  createCard: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  createLabel: {
    fontSize: font.small,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  createRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: font.body,
    color: colors.text,
    backgroundColor: colors.background,
  },
  primaryButton: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl - 4,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  primaryButtonPressed: {
    backgroundColor: colors.accentPressed,
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: font.body,
    fontWeight: '700',
  },
  list: {
    marginTop: spacing.xl,
    gap: spacing.sm + 2,
  },
  card: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cardEditing: {
    padding: spacing.md + 2,
    borderColor: colors.accent,
    borderWidth: 1,
  },
  cardMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md + 2,
    minHeight: MIN_TOUCH + 16,
  },
  cardMainPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchText: {
    fontSize: font.heading,
    fontWeight: '700',
  },
  name: {
    fontSize: font.body,
    fontWeight: '600',
    color: colors.text,
  },
  count: {
    marginTop: 2,
    fontSize: font.caption,
    color: colors.textMuted,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md + 2,
    paddingBottom: spacing.md,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  pill: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  pillPressed: {
    opacity: 0.7,
  },
  pillText: {
    fontSize: font.small,
    fontWeight: '600',
    color: colors.text,
  },
  pillPrimary: {
    backgroundColor: colors.accent,
  },
  pillPrimaryText: {
    color: colors.onAccent,
  },
  pillDanger: {
    backgroundColor: colors.dangerSoft,
  },
  pillDangerText: {
    color: colors.danger,
  },
  error: {
    marginTop: spacing.sm,
    fontSize: font.small,
    color: colors.danger,
  },
});
