import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import { buildExport, exportFileName } from '../data/exportRepository';
import { Button } from './Buttons';
import { SettingBox } from './ChoiceGroup';

/**
 * Notları JSON dosyası olarak dışa aktarma: dosya geçici klasöre yazılır ve sistemin paylaşım
 * penceresi açılır (Dosyalar'a kaydet, e-posta vb. kullanıcının seçimi). Uygulama hiçbir yere
 * kendiliğinden göndermez.
 */
export function ExportSetting() {
  const db = useDatabase();
  const [busy, setBusy] = useState(false);

  async function exportNotes() {
    setBusy(true);
    try {
      const exportedAt = new Date().toISOString();
      const data = await buildExport(db, exportedAt);
      const file = new File(Paths.cache, exportFileName(exportedAt));
      if (file.exists) {
        file.delete();
      }
      file.create();
      await file.write(JSON.stringify(data, null, 2));
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Paylaşım yok', 'Bu cihazda dosya paylaşımı kullanılamıyor.');
        return;
      }
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Notları dışa aktar',
        UTI: 'public.json',
      });
    } catch {
      Alert.alert('Dışa aktarılamadı', 'Dosya hazırlanamadı. Tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingBox
      title="Notları dışa aktar"
      hint="Tüm notların, kategorilerin ve bekleyen girişlerin tek bir JSON dosyası olarak paylaşılır. Dosyayı nereye göndereceğini sen seçersin."
    >
      <Button
        label={busy ? 'Hazırlanıyor…' : 'Dışa aktar'}
        variant="secondary"
        disabled={busy}
        onPress={() => void exportNotes()}
      />
    </SettingBox>
  );
}
