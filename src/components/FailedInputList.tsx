import { randomUUID } from 'expo-crypto';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import {
  deleteOpenInput,
  retryFailedInput,
  saveFailedInputAsNote,
} from '../data/noteInputRepository';
import { inputFailureMessage, isTooLongForAi, type NoteInput } from '../domain/noteInput';
import {
  type Palette,
  useThemedStyles,
} from '../ui/theme';

type Props = {
  inputs: readonly NoteInput[];
  /** Bir işlemden sonra listeleri yenilemek ve (tekrar denemede) işlemeyi tetiklemek için. */
  onChanged: () => void | Promise<void>;
  /** Giriş not olarak kaydedilince; ekran nota götüren satırı gösterir. */
  onSavedAsNote?: (noteId: string) => void;
};

/**
 * «İşlenemedi» kartları (D-04, AC-25). Kart not değildir; ham metni gösterir ve üç seçenek sunar:
 * «Tekrar dene» (girişi bekleyene döndürür), «Not olarak kaydet» (ham metni tek not olarak
 * Gelen Kutusu'na yazar) ve «Sil». Aynı anda tek işlem; veritabanı da yalnız `failed` durumundaki
 * girişi değiştirdiği için hızlı çift dokunma mükerrer sonuç üretmez.
 */
export function FailedInputList({ inputs, onChanged, onSavedAsNote }: Props) {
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

  function handleRetry(input: NoteInput) {
    void runExclusive(async () => {
      await retryFailedInput(db, input.id);
    });
  }

  function handleSaveAsNote(input: NoteInput) {
    void runExclusive(async () => {
      const noteId = randomUUID();
      const saved = await saveFailedInputAsNote(db, {
        id: input.id,
        noteId,
        now: new Date().toISOString(),
      });
      if (saved) {
        onSavedAsNote?.(noteId);
      }
    });
  }

  function handleDelete(input: NoteInput) {
    Alert.alert('Girişi sil', 'Bu işlenemeyen giriş kalıcı olarak silinecek.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () =>
          void runExclusive(async () => {
            await deleteOpenInput(db, input.id);
          }),
      },
    ]);
  }

  return (
    <View>
      {inputs.map((input) => (
        <View key={input.id} style={styles.card}>
          <Text style={styles.badge}>İşlenemedi</Text>
          <Text style={styles.text} numberOfLines={6}>
            {input.rawText.trim()}
          </Text>
          <Text style={styles.reason}>{inputFailureMessage(input)}</Text>
          <View style={styles.actions}>
            {!isTooLongForAi(input.rawText) && (
              <Action label="Tekrar dene" disabled={busy} onPress={() => handleRetry(input)} />
            )}
            <Action
              label="Not olarak kaydet"
              disabled={busy}
              onPress={() => handleSaveAsNote(input)}
            />
            <Action label="Sil" destructive disabled={busy} onPress={() => handleDelete(input)} />
          </View>
        </View>
      ))}
    </View>
  );
}

function Action({
  label,
  onPress,
  disabled,
  destructive = false,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  destructive?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      hitSlop={6}
      style={({ pressed }) => [styles.action, pressed && styles.dimmed]}
    >
      <Text style={[styles.actionText, destructive && styles.destructive, disabled && styles.disabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  dimmed: {
    opacity: 0.6,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.dangerSoft,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    backgroundColor: colors.dangerSoft,
  },
  badge: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '700',
    color: colors.danger,
    marginBottom: 6,
  },
  text: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 21,
  },
  reason: {
    marginTop: 6,
    fontSize: 13,
    color: colors.textMuted,
  },
  actions: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  action: {
    marginRight: 16,
    paddingVertical: 4,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.accent,
  },
  destructive: {
    color: colors.danger,
  },
  disabled: {
    opacity: 0.5,
  },
});
