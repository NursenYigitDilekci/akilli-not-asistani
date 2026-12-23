import type { AppDatabase } from './database';
import { wipeLocalData } from './localDataRepository';
import { getSetting, setSetting } from './settingsRepository';

/**
 * Boş test modu (`npm run start:bos`): gerçek veritabanına dokunmadan uygulamayı yeni kullanıcı
 * gibi denemek için. Yalnız geliştirme paketinde çalışır; yayın paketinde kimlik yok sayılır.
 */

export const DATABASE_NAME = 'akilli-not.db';
export const TEST_DATABASE_NAME = 'akilli-not-test.db';

const TEST_RUN_KEY = 'test_run_id';

/** Komut her çalıştığında değişen kimlik; mod kapalıysa `null`. */
export function readTestRunId(
  isDev: boolean = __DEV__,
  value: string | undefined = process.env.EXPO_PUBLIC_TEST_RUN,
): string | null {
  return isDev && value ? value : null;
}

export function databaseName(testRunId: string | null): string {
  return testRunId === null ? DATABASE_NAME : TEST_DATABASE_NAME;
}

/**
 * Yeni bir test çalıştırmasında test veritabanını boşaltır; aynı çalıştırmada (uygulama kapatılıp
 * açılınca) veriyi korur. Yalnız `TEST_DATABASE_NAME` ile açılmış veritabanı verilmelidir.
 */
export async function prepareTestDatabase(db: AppDatabase, testRunId: string): Promise<void> {
  if ((await getSetting(db, TEST_RUN_KEY)) === testRunId) {
    return;
  }
  await wipeLocalData(db);
  await setSetting(db, TEST_RUN_KEY, testRunId);
}
