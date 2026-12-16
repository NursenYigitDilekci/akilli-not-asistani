import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { NoteInput } from '../domain/noteInput';
import { EmptyState } from './Section';

type Props = {
  inputs: readonly NoteInput[];
  /** Şu an işlenen giriş. */
  processingId: string | null;
  /** Bu oturumda işlenemeyen girişler (P3'e kadar bekler). */
  failedIds: ReadonlySet<string>;
  /** İşlemci etiketi, ör. «simülasyon». */
  processorLabel: string;
  onDelete: (input: NoteInput) => void;
};

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

/** «16.12 22:31» biçiminde, cihazın yerel saatine göre. */
function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Bekleyen girişler. Düzenleme sunulmaz; yalnız silinebilir (PRD D-01, AC-23).
 * Durum: Bekliyor / İşleniyor (işlemci etiketiyle) / İşlenemedi.
 */
export function PendingInputList({
  inputs,
  processingId,
  failedIds,
  processorLabel,
  onDelete,
}: Props) {
  function statusText(id: string): string {
    if (id === processingId) {
      return `İşleniyor (${processorLabel})…`;
    }
    if (failedIds.has(id)) {
      return 'İşlenemedi, bekliyor';
    }
    return 'Bekliyor';
  }

  if (inputs.length === 0) {
    return <EmptyState message="Bekleyen giriş yok." />;
  }

  return (
    <View>
      {inputs.map((input) => (
        <View key={input.id} style={styles.card}>
          <Text style={styles.text} numberOfLines={4}>
            {input.rawText.trim()}
          </Text>
          <View style={styles.footer}>
            <Text
              style={[styles.meta, failedIds.has(input.id) && styles.metaError]}
              accessibilityLiveRegion="polite"
            >
              {statusText(input.id)} · {formatTime(input.createdAt)}
            </Text>
            <Pressable
              onPress={() => onDelete(input)}
              accessibilityRole="button"
              accessibilityLabel="Bekleyen girişi sil"
              hitSlop={8}
            >
              <Text style={styles.delete}>Sil</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#f9fafb',
  },
  text: {
    fontSize: 15,
    color: '#111827',
    lineHeight: 21,
  },
  footer: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  meta: {
    flexShrink: 1,
    marginRight: 12,
    fontSize: 13,
    color: '#6b7280',
  },
  metaError: {
    color: '#b91c1c',
  },
  delete: {
    fontSize: 14,
    fontWeight: '600',
    color: '#b91c1c',
  },
});
