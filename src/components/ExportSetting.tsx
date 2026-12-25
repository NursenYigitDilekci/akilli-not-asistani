import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import {
  buildExport,
  exportFileName,
  type ExportFormat,
  exportToCsv,
} from '../data/exportRepository';
import { Button } from './Buttons';
import { SettingBox } from './ChoiceGroup';
import { spacing } from '../ui/theme';

const SHARE_TYPE: Record<ExportFormat, { mimeType: string; UTI: string }> = {
  csv: { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' },
  json: { mimeType: 'application/json', UTI: 'public.json' },
};

/**
 * Notları dışa aktarma: Excel için CSV (BL-27) veya her alanı içeren JSON. Dosya geçici klasöre yazılır ve sistemin paylaşım
 * penceresi açılır (Dosyalar'a kaydet, e-posta vb. kullanıcının seçimi). Uygulama hiçbir yere
 * kendiliğinden göndermez.
 */
export function ExportSetting() {
  const db = useDatabase();
  const [busy, setBusy] = useState<ExportFormat | null>(null);

  async function exportNotes(format: ExportFormat) {
    setBusy(format);
    try {
      const exportedAt = new Date().toISOString();
      const data = await buildExport(db, exportedAt);
      const file = new File(Paths.cache, exportFileName(exportedAt, format));
      if (file.exists) {
        file.delete();
      }
      file.create();
      await file.write(format === 'csv' ? exportToCsv(data) : JSON.stringify(data, null, 2));
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Paylaşım yok', 'Bu cihazda dosya paylaşımı kullanılamıyor.');
        return;
      }
      await Sharing.shareAsync(file.uri, {
        dialogTitle: 'Notları dışa aktar',
        ...SHARE_TYPE[format],
      });
    } catch {
      Alert.alert('Dışa aktarılamadı', 'Dosya hazırlanamadı. Tekrar dene.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <SettingBox
      title="Notları dışa aktar"
      hint="CSV, Excel ve Google E-Tablolar’da tablo olarak açılır. JSON, bütün bilgileri içeren yedektir. Dosyayı nereye göndereceğini sen seçersin."
    >
      <View style={styles.actions}>
        <Button
          label={busy === 'csv' ? 'Hazırlanıyor…' : 'Excel için CSV'}
          variant="secondary"
          disabled={busy !== null}
          onPress={() => void exportNotes('csv')}
        />
        <Button
          label={busy === 'json' ? 'Hazırlanıyor…' : 'JSON yedek'}
          variant="secondary"
          disabled={busy !== null}
          onPress={() => void exportNotes('json')}
        />
      </View>
    </SettingBox>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
