import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { createCategory, deleteCategory, renameCategory } from '../data/categoryRepository';
import { useDatabase } from '../data/DatabaseProvider';
import { categoryErrorMessage, type Category } from '../domain/category';
import { colors } from '../ui/theme';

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
      {categories.map((category) =>
        editingId === category.id ? (
          <View key={category.id} style={styles.row}>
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
            <View style={styles.actions}>
              <Pressable onPress={cancelEdit} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.secondaryAction}>Vazgeç</Text>
              </Pressable>
              <Pressable onPress={() => handleRename(category.id)} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.primaryAction}>Kaydet</Text>
              </Pressable>
            </View>
            {editError !== null && <Text style={styles.error}>{editError}</Text>}
          </View>
        ) : (
          <View key={category.id} style={[styles.row, styles.rowInline]}>
            <Pressable
              style={styles.nameButton}
              onPress={() => router.push({ pathname: '/category/[id]', params: { id: category.id } })}
              accessibilityRole="button"
              accessibilityHint="Kategorinin notlarını açar"
            >
              <Text style={styles.name} numberOfLines={1}>
                {category.name}
                <Text style={styles.count}> · {category.noteCount}</Text>
              </Text>
            </Pressable>
            {!category.isInbox && (
              <View style={styles.actions}>
                <Pressable
                  onPress={() => startEdit(category)}
                  accessibilityRole="button"
                  accessibilityLabel={`${category.name} kategorisini yeniden adlandır`}
                  hitSlop={8}
                >
                  <Text style={styles.secondaryAction}>Düzenle</Text>
                </Pressable>
                <Pressable
                  onPress={() => confirmDelete(category)}
                  accessibilityRole="button"
                  accessibilityLabel={`${category.name} kategorisini sil`}
                  hitSlop={8}
                >
                  <Text style={styles.deleteAction}>Sil</Text>
                </Pressable>
              </View>
            )}
          </View>
        ),
      )}

      <View style={styles.createRow}>
        <TextInput
          style={[styles.input, styles.createInput]}
          value={newName}
          onChangeText={(value) => {
            setNewName(value);
            setCreateError(null);
          }}
          placeholder="Yeni kategori adı"
          placeholderTextColor={colors.placeholder}
          accessibilityLabel="Yeni kategori adı"
          returnKeyType="done"
          onSubmitEditing={handleCreate}
        />
        <Pressable onPress={handleCreate} accessibilityRole="button" style={styles.addButton}>
          <Text style={styles.addButtonText}>Ekle</Text>
        </Pressable>
      </View>
      {createError !== null && <Text style={styles.error}>{createError}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nameButton: {
    flex: 1,
  },
  name: {
    fontSize: 16,
    color: colors.text,
  },
  count: {
    color: colors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 16,
    marginTop: 4,
  },
  primaryAction: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.accent,
  },
  secondaryAction: {
    fontSize: 14,
    color: colors.text,
  },
  deleteAction: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.danger,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15,
    color: colors.text,
  },
  createRow: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
  },
  createInput: {
    flex: 1,
  },
  addButton: {
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  addButtonText: {
    color: colors.onAccent,
    fontSize: 15,
    fontWeight: '600',
  },
  error: {
    marginTop: 6,
    fontSize: 14,
    color: colors.danger,
  },
});
