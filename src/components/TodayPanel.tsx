import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import type { SqlExecutor } from '../data/database';
import { getSetting, setSetting } from '../data/settingsRepository';
import type { Note } from '../domain/note';
import { dueNowLabel, dueNowTasks } from '../domain/taskGroups';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { font, MIN_TOUCH, type Palette, radius, spacing, useColors, useThemedStyles } from '../ui/theme';
import { NoteList } from './NoteList';

export const TODAY_PANEL_OPEN_KEY = 'today_panel_open';

const loadOpen = async (db: SqlExecutor) => (await getSetting(db, TODAY_PANEL_OPEN_KEY)) === '1';

/**
 * Yaz ekranındaki «Bugün» paneli (BL-22): bugünkü ve geciken açık görevler. Varsayılan kapalıdır;
 * açık/kapalı seçimi hatırlanır. Böyle görev yoksa hiç görünmez.
 */
export function TodayPanel({
  tasks,
  today,
  onChanged,
}: {
  tasks: readonly Note[];
  today: string;
  onChanged: () => void | Promise<void>;
}) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const db = useDatabase();
  const saved = useLocalQuery<boolean>(loadOpen, false);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? saved.data;
  const label = dueNowLabel(tasks, today);

  if (label === null) {
    return null;
  }

  function toggle() {
    setChosen(!open);
    // Kaydedilemezse yalnız seçim hatırlanmaz; panel yine açılır/kapanır.
    setSetting(db, TODAY_PANEL_OPEN_KEY, open ? '0' : '1').catch(() => undefined);
  }

  return (
    <View style={styles.box}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint={open ? 'Görevleri gizler' : 'Görevleri gösterir'}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <Text style={styles.label}>{label}</Text>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.textMuted}
        />
      </Pressable>
      {open && (
        <View style={styles.content}>
          <NoteList
            notes={dueNowTasks(tasks, today)}
            emptyMessage=""
            compact
            showCategory
            removesCompleted
            onChanged={onChanged}
          />
          <Pressable
            onPress={() => router.navigate('/yapilacaklar')}
            accessibilityRole="link"
            style={({ pressed }) => [styles.all, pressed && styles.dimmed]}
          >
            <Text style={styles.allText}>Tüm yapılacaklar ›</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    box: {
      marginTop: spacing.xl,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: MIN_TOUCH + 4,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    pressed: {
      backgroundColor: colors.surfaceMuted,
    },
    label: {
      flex: 1,
      fontSize: font.body,
      fontWeight: '600',
      color: colors.text,
    },
    content: {
      marginTop: spacing.sm,
    },
    all: {
      minHeight: MIN_TOUCH,
      alignSelf: 'flex-start',
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
    },
    allText: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.accent,
    },
    dimmed: {
      opacity: 0.6,
    },
  });
