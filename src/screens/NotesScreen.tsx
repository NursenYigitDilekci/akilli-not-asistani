import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NoteList } from '../components/NoteList';
import { EmptyState } from '../components/Section';
import { TabHeader } from '../components/TabHeader';
import type { SqlExecutor } from '../data/database';
import { listCategories } from '../data/categoryRepository';
import { useDatabase } from '../data/DatabaseProvider';
import { deleteNotesByIds, listRecentNotes } from '../data/noteRepository';
import { INBOX_CATEGORY_ID } from '../data/schema';
import { countTrash } from '../data/trashRepository';
import type { Category } from '../domain/category';
import type { Note } from '../domain/note';
import { groupNotesByCategory } from '../domain/noteGroups';
import { TRASH_RETENTION_DAYS } from '../domain/trash';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { useNoteUndo } from '../hooks/useNoteUndo';
import { categoryColor } from '../ui/categoryColor';
import {
  font,
  MIN_TOUCH,
  type Palette,
  radius,
  spacing,
  useColorSchemeName,
  useThemedStyles,
} from '../ui/theme';

/** Notlar sekmesindeki «Son notlar» görünümünde gösterilen en fazla not. */
export const NOTES_TAB_RECENT_LIMIT = 30;

const loadRecent = (db: SqlExecutor) => listRecentNotes(db, NOTES_TAB_RECENT_LIMIT);

type NotesView = 'categories' | 'recent';

const SEGMENTS: readonly { value: NotesView; label: string }[] = [
  { value: 'categories', label: 'Kategoriler' },
  { value: 'recent', label: 'Son notlar' },
];

/**
 * Notlar sekmesi (ADR-026): üstte iki görünüm arasında geçiş — «Kategoriler» (dikey liste, not
 * sayısıyla; dokununca kategori ekranı) ve «Son notlar» (son 30 not, kategoriye göre gruplu; sade
 * satırlar). Aynı anda tek liste görünür.
 */
export function NotesScreen() {
  const styles = useThemedStyles(makeStyles);
  const scheme = useColorSchemeName();
  const [view, setView] = useState<NotesView>('categories');
  const categories = useLocalQuery<Category[]>(listCategories, []);
  const recent = useLocalQuery<Note[]>(loadRecent, []);
  const trashCount = useLocalQuery<number>(countTrash, 0);
  // Son notlar boşken var olan notların hepsi açık görevdir (açık görevler burada gösterilmez, D-14).
  const openTaskCount = categories.data.reduce((sum, category) => sum + category.noteCount, 0);
  const db = useDatabase();
  const offerUndo = useNoteUndo();
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);

  // Onay penceresi açıkken liste değişse bile yalnız kullanıcının gördüğü notlar silinir.
  function confirmDeleteRecent() {
    const ids = recent.data.map((note) => note.id);
    if (ids.length === 0 || deletingRef.current) {
      return;
    }
    Alert.alert(
      'Tümünü sil',
      `Son notlardaki ${ids.length} not çöp kutusuna taşınacak; ${TRASH_RETENTION_DAYS} gün içinde geri getirebilirsin. Kategoriler ve Yapılacaklar'daki açık görevler kalır.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Tümünü sil', style: 'destructive', onPress: () => void deleteRecent(ids) },
      ],
    );
  }

  async function deleteRecent(ids: string[]) {
    if (deletingRef.current) {
      return;
    }
    deletingRef.current = true;
    setDeleting(true);
    try {
      offerUndo(await deleteNotesByIds(db, ids));
    } catch {
      Alert.alert('Silinemedi', 'Notlar silinemedi. Tekrar dene.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
      await Promise.all([recent.reload(), categories.reload(), trashCount.reload()]);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <TabHeader title="Notlar" />

        <View style={styles.segments} accessibilityRole="tablist">
          {SEGMENTS.map((segment) => {
            const selected = segment.value === view;
            return (
              <Pressable
                key={segment.value}
                onPress={() => setView(segment.value)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.segment,
                  selected && styles.segmentSelected,
                  pressed && styles.dimmed,
                ]}
              >
                <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                  {segment.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {view === 'categories' ? (
          categories.status === 'error' ? (
            <Text style={styles.loadError}>Kategoriler yüklenemedi.</Text>
          ) : (
            <>
              <View style={styles.list}>
                {categories.data.map((category, index) => {
                  const color = categoryColor(category.colorIndex, category.isInbox, scheme);
                  return (
                    <Pressable
                      key={category.id}
                      onPress={() =>
                        router.push({ pathname: '/category/[id]', params: { id: category.id } })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`${category.name}, ${category.noteCount} not`}
                      accessibilityHint="Kategorinin notlarını açar"
                      style={({ pressed }) => [
                        styles.row,
                        index > 0 && styles.divider,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={[styles.dot, { backgroundColor: color.text }]} />
                      <Text style={styles.rowText} numberOfLines={1}>
                        {category.name}
                      </Text>
                      <Text style={styles.count}>{category.noteCount}</Text>
                      <Text style={styles.chevron}>›</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                onPress={() => router.push('/categories')}
                accessibilityRole="button"
                style={({ pressed }) => [styles.manage, pressed && styles.dimmed]}
                hitSlop={8}
              >
                <Text style={styles.manageText}>Kategorileri düzenle</Text>
              </Pressable>
            </>
          )
        ) : recent.status === 'error' ? (
          <Text style={styles.loadError}>Notlar yüklenemedi.</Text>
        ) : recent.status === 'ready' && recent.data.length === 0 ? (
          openTaskCount > 0 ? (
            <>
              <EmptyState
                message={`Yazdıkların görev olarak ayrıldı: ${openTaskCount} açık görev Yapılacaklar'da. Notlar ve tamamlanan görevler burada görünür.`}
              />
              <Pressable
                onPress={() => router.navigate('/yapilacaklar')}
                accessibilityRole="link"
                style={({ pressed }) => [styles.manage, pressed && styles.dimmed]}
                hitSlop={8}
              >
                <Text style={styles.manageText}>Yapılacaklar&apos;ı aç</Text>
              </Pressable>
            </>
          ) : (
            <EmptyState message="Henüz not yok. Yazdıkların kategorilere ayrılınca burada görünür." />
          )
        ) : (
          <>
            <Pressable
              onPress={confirmDeleteRecent}
              disabled={deleting}
              accessibilityRole="button"
              accessibilityState={{ disabled: deleting }}
              accessibilityHint="Son notlardaki notları onaydan sonra siler"
              hitSlop={8}
              style={({ pressed }) => [styles.deleteAll, pressed && styles.deleteAllPressed]}
            >
              <Text style={styles.deleteAllText}>
                {deleting ? 'Siliniyor…' : `Tümünü sil (${recent.data.length})`}
              </Text>
            </Pressable>
            {groupNotesByCategory(recent.data, INBOX_CATEGORY_ID).map((group) => {
              const color = categoryColor(
                group.colorIndex,
                group.categoryId === INBOX_CATEGORY_ID,
                scheme,
              );
              return (
                <View key={group.categoryId} style={styles.group}>
                  <View style={styles.groupHeader}>
                    <View style={[styles.dot, { backgroundColor: color.text }]} />
                    <Text style={styles.groupTitle} accessibilityRole="header" numberOfLines={1}>
                      {group.categoryName}
                    </Text>
                    <Text style={styles.count}>{group.notes.length}</Text>
                  </View>
                  <NoteList
                    notes={group.notes}
                    compact
                    emptyMessage=""
                    onChanged={recent.reload}
                  />
                </View>
              );
            })}
          </>
        )}
        {trashCount.data > 0 && (
          <Pressable
            onPress={() => router.push('/trash')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.manage, pressed && styles.dimmed]}
            hitSlop={8}
          >
            <Text style={styles.manageText}>Çöp kutusu ({trashCount.data})</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: spacing.xl - 4,
      paddingBottom: spacing.xxl,
    },
    segments: {
      flexDirection: 'row',
      marginTop: spacing.lg,
      marginBottom: spacing.lg,
      padding: 3,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
    },
    segment: {
      flex: 1,
      minHeight: MIN_TOUCH - 6,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md - 3,
    },
    segmentSelected: {
      backgroundColor: colors.segmentSelected,
    },
    segmentText: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.textMuted,
    },
    segmentTextSelected: {
      color: colors.text,
    },
    list: {
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: MIN_TOUCH + 6,
      paddingHorizontal: spacing.lg,
      gap: spacing.md,
    },
    divider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    pressed: {
      backgroundColor: colors.surfaceMuted,
    },
    group: {
      marginBottom: spacing.lg,
    },
    groupHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    groupTitle: {
      flex: 1,
      fontSize: font.heading,
      fontWeight: '700',
      color: colors.text,
    },
    dot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    rowText: {
      flex: 1,
      fontSize: font.body,
      color: colors.text,
    },
    count: {
      fontSize: font.small,
      color: colors.textMuted,
    },
    chevron: {
      fontSize: font.heading + 3,
      color: colors.textMuted,
    },
    manage: {
      alignSelf: 'flex-start',
      marginTop: spacing.md,
      paddingVertical: spacing.sm,
    },
    manageText: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.accent,
    },
    deleteAll: {
      alignSelf: 'flex-end',
      marginBottom: spacing.sm,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: radius.sm,
    },
    deleteAllPressed: {
      backgroundColor: colors.dangerSoft,
    },
    deleteAllText: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.danger,
    },
    loadError: {
      fontSize: font.small,
      color: colors.danger,
    },
  });
