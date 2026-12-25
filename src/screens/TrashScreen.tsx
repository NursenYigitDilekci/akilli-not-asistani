import { randomUUID } from 'expo-crypto';
import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../components/Buttons';
import { EmptyState } from '../components/Section';
import type { SqlExecutor } from '../data/database';
import { useDatabase } from '../data/DatabaseProvider';
import { emitDataChanged } from '../data/dataEvents';
import {
  deleteFromTrash,
  listTrash,
  restoreNotes,
  type TrashedNote,
} from '../data/trashRepository';
import { TRASH_RETENTION_DAYS, trashRemainingLabel } from '../domain/trash';
import { useLocalQuery } from '../hooks/useLocalQuery';
import { font, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

const loadTrash = (db: SqlExecutor) => listTrash(db);

/** Çöp kutusu (BL-29, ADR-033): silinen notlar 30 gün durur; geri getirilir veya kalıcı silinir. */
export function TrashScreen() {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const trash = useLocalQuery<TrashedNote[]>(loadTrash, []);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  async function run(task: () => Promise<unknown>, failure: string) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      await task();
    } catch {
      Alert.alert('Yapılamadı', failure);
    } finally {
      busyRef.current = false;
      setBusy(false);
      await trash.reload();
      emitDataChanged();
    }
  }

  function confirmDelete(ids: string[], title: string, message: string) {
    Alert.alert(title, message, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Kalıcı sil',
        style: 'destructive',
        onPress: () => void run(() => deleteFromTrash(db, ids), 'Notlar silinemedi. Tekrar dene.'),
      },
    ]);
  }

  const now = new Date();
  return (
    <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <Text style={styles.info}>
        Sildiğin notlar {TRASH_RETENTION_DAYS} gün burada durur, sonra kalıcı olarak silinir. Çöp
        kutusu yalnız bu telefondadır; diğer cihazlarında görünmez.
      </Text>
      {trash.status === 'error' && <Text style={styles.error}>Çöp kutusu yüklenemedi.</Text>}
      {trash.status === 'ready' && trash.data.length === 0 && (
        <EmptyState message="Çöp kutusu boş." />
      )}
      {trash.data.map((note) => (
        <View key={note.id} style={styles.card}>
          <Text style={styles.text} numberOfLines={4}>
            {note.text}
          </Text>
          <Text style={styles.meta}>
            {note.categoryName} · {trashRemainingLabel(note.trashedAt, now)}
          </Text>
          <View style={styles.actions}>
            <Button
              label="Geri getir"
              variant="secondary"
              disabled={busy}
              onPress={() =>
                void run(
                  () => restoreNotes(db, [note.id], randomUUID),
                  'Not geri getirilemedi. Tekrar dene.',
                )
              }
            />
            <Button
              label="Kalıcı sil"
              variant="danger"
              disabled={busy}
              onPress={() =>
                confirmDelete([note.id], 'Kalıcı sil', 'Bu not kalıcı olarak silinecek. Geri alınamaz.')
              }
            />
          </View>
        </View>
      ))}
      {trash.data.length > 0 && (
        <View style={styles.empty}>
          <Button
            label={`Çöp kutusunu boşalt (${trash.data.length})`}
            variant="danger"
            disabled={busy}
            onPress={() =>
              confirmDelete(
                trash.data.map((note) => note.id),
                'Çöp kutusunu boşalt',
                `${trash.data.length} not kalıcı olarak silinecek. Geri alınamaz.`,
              )
            }
          />
        </View>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    content: {
      padding: spacing.xl - 4,
      paddingBottom: spacing.xxl,
    },
    info: {
      marginBottom: spacing.md,
      fontSize: font.small,
      lineHeight: 20,
      color: colors.textMuted,
    },
    error: {
      fontSize: font.small,
      color: colors.danger,
    },
    card: {
      marginTop: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    text: {
      fontSize: font.body,
      lineHeight: 22,
      color: colors.text,
    },
    meta: {
      marginTop: spacing.sm,
      fontSize: font.caption,
      color: colors.textMuted,
    },
    actions: {
      marginTop: spacing.md,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    empty: {
      marginTop: spacing.xl,
    },
  });
