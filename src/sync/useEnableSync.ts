import { router } from 'expo-router';
import { Alert } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { useDatabase } from '../data/DatabaseProvider';
import { enableSync, isSyncEnabled } from './syncEngine';
import { currentUserId, useSync } from './SyncProvider';

/**
 * Bulut eşitlemesini açma akışı: Ayarlar'daki düğme ve girişten sonraki soru aynı yolu kullanır.
 * Eşitleme hiçbir zaman sorulmadan açılmaz (D-23).
 */
export function useEnableSync() {
  const db = useDatabase();
  const { client } = useAuth();
  const { available, syncNow } = useSync();

  async function enable(rebind = false): Promise<void> {
    try {
      const userId = client === null ? null : await currentUserId(client);
      if (userId === null) {
        router.push('/account');
        return;
      }
      if ((await enableSync(db, userId, { rebind })) === 'other_account') {
        Alert.alert(
          'Bu telefon başka bir hesaba bağlı',
          'Daha önce başka bir hesapla eşitlendi. Bu hesaba bağlarsan telefondaki notlar bu hesaba da gönderilir. Devam edilsin mi?',
          [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Bu hesaba bağla', onPress: () => void enable(true) },
          ],
        );
        return;
      }
      await syncNow();
    } catch {
      Alert.alert('Açılamadı', 'Eşitleme açılamadı. Bağlantını kontrol edip tekrar dene.');
    }
  }

  /** Girişten hemen sonra: eşitleme kapalıysa açılsın mı diye sorar. */
  async function offer(): Promise<void> {
    if (!available || (await isSyncEnabled(db).catch(() => true))) {
      return;
    }
    Alert.alert(
      'Notların hesabına yedeklensin mi?',
      'Notların ve kategorilerin sunucuda saklanır; aynı hesapla girdiğin diğer telefonlarda da görünür. Ayarlar’dan istediğin zaman kapatabilirsin.',
      [
        { text: 'Şimdi değil', style: 'cancel' },
        { text: 'Yedekle', onPress: () => void enable() },
      ],
    );
  }

  return { enable, offer };
}
