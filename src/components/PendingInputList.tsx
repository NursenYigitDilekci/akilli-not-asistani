import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MAX_AUTO_ATTEMPTS, type NoteInput } from '../domain/noteInput';
import {
  type Palette,
  useThemedStyles,
} from '../ui/theme';
import { EmptyState } from './Section';

type Props = {
  inputs: readonly NoteInput[];
  /** Şu an işlenen giriş. */
  processingId: string | null;
  /** İşlemci internet gerektiriyor ve bağlantı yok. */
  offline: boolean;
  /** Giriş yapılmadığı / hesap izinsiz olduğu için bekleniyor (D-09). */
  blocked: 'signed_out' | 'forbidden' | 'consent' | 'quota' | null;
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
 * Durum: Bekliyor / İşleniyor (işlemci etiketiyle) / Tekrar denenecek (deneme n/3) /
 * Bağlantı bekleniyor / Giriş bekleniyor. Otomatik denemeler tükenen giriş «İşlenemedi» kartına geçer (D-04).
 */
export function PendingInputList({
  inputs,
  processingId,
  offline,
  blocked,
  processorLabel,
  onDelete,
}: Props) {
  const styles = useThemedStyles(makeStyles);
  function isRetrying(input: NoteInput): boolean {
    return input.id !== processingId && input.attemptCount > 0;
  }

  function statusText(input: NoteInput): string {
    if (input.id === processingId) {
      return `İşleniyor (${processorLabel})…`;
    }
    if (offline) {
      return 'Bağlantı bekleniyor';
    }
    if (blocked === 'signed_out') {
      return 'Giriş bekleniyor';
    }
    if (blocked === 'forbidden') {
      return 'Hesap izni bekleniyor';
    }
    if (blocked === 'consent') {
      return 'Onay bekleniyor';
    }
    if (blocked === 'quota') {
      return 'Günlük sınır doldu';
    }
    if (input.attemptCount > 0) {
      return `Tekrar denenecek (deneme ${input.attemptCount}/${MAX_AUTO_ATTEMPTS})`;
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
              style={[styles.meta, isRetrying(input) && styles.metaError]}
              accessibilityLiveRegion="polite"
            >
              {statusText(input)} · {formatTime(input.createdAt)}
            </Text>
            <Pressable
              onPress={() => onDelete(input)}
              accessibilityRole="button"
              accessibilityLabel="Bekleyen girişi sil"
              hitSlop={8}
              style={({ pressed }) => pressed && styles.dimmed}
            >
              <Text style={styles.delete}>Sil</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  dimmed: {
    opacity: 0.6,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    backgroundColor: colors.surface,
  },
  text: {
    fontSize: 15,
    color: colors.text,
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
    color: colors.textMuted,
  },
  metaError: {
    color: colors.danger,
  },
  delete: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.danger,
  },
});
