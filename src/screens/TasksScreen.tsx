import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NoteList } from '../components/NoteList';
import { EmptyState, Section } from '../components/Section';
import { TabHeader } from '../components/TabHeader';
import { listOpenTasks } from '../data/noteRepository';
import { localDateKey } from '../domain/localDate';
import type { Note } from '../domain/note';
import { groupOpenTasks } from '../domain/taskGroups';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { font, type Palette, spacing, useThemedStyles } from '../ui/theme';

/**
 * Yapılacaklar sekmesi (ADR-026): açık görevler Gecikti / Bugün / Yakında / Tarihsiz gruplarında.
 * Tamamlanan görev listeden çıkar (Notlar → Son notlar'da görünür).
 */
export function TasksScreen() {
  const styles = useThemedStyles(makeStyles);
  const openTasks = useLocalQuery<Note[]>(listOpenTasks, []);
  const groups = groupOpenTasks(openTasks.data, localDateKey(new Date()));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <TabHeader title="Yapılacaklar" />
        {openTasks.status === 'error' ? (
          <Text style={styles.loadError}>Görevler yüklenemedi.</Text>
        ) : groups.length === 0 ? (
          openTasks.status === 'ready' && (
            <View style={styles.empty}>
              <EmptyState message="Açık görevin yok. “Yarın faturayı öde” gibi yazdığın işler burada görünür." />
            </View>
          )
        ) : (
          groups.map((group) => (
            <Section key={group.key} title={`${group.title} · ${group.tasks.length}`}>
              <NoteList
                notes={group.tasks}
                showCategory
                compact
                emptyMessage=""
                removesCompleted
                overdueInHeading={group.key === 'overdue'}
                onChanged={openTasks.reload}
              />
            </Section>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: spacing.xl - 4,
      paddingBottom: spacing.xxl,
    },
    empty: {
      marginTop: spacing.xl,
    },
    loadError: {
      marginTop: spacing.xl,
      fontSize: font.small,
      color: colors.danger,
    },
  });
