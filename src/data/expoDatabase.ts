import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { AppDatabase, SqlExecutor, SqlValue } from './database';

/** Her bağlantıda geçerli olması gereken ayarlar. */
const CONNECTION_PRAGMAS = `
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`;

function toExecutor(db: SQLiteDatabase): SqlExecutor {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: readonly SqlValue[] = []) => {
      const result = await db.runAsync(sql, [...params]);
      return { changes: result.changes };
    },
    getAll: <T>(sql: string, params: readonly SqlValue[] = []) =>
      db.getAllAsync<T>(sql, [...params]),
    getFirst: <T>(sql: string, params: readonly SqlValue[] = []) =>
      db.getFirstAsync<T>(sql, [...params]),
  };
}

/**
 * Cihazdaki veritabanını açar.
 *
 * Transaction'lar ayrı bir bağlantıda yürütülür, böylece arada çalışan başka sorgular
 * transaction'a karışmaz. expo-sqlite'ın `withExclusiveTransactionAsync` metodu da
 * yeni bağlantı açar ama `foreign_keys` ayarını o bağlantıda açmaz; bu yüzden
 * aynı yaklaşım burada ayarlar uygulanarak yapılır.
 */
export async function openExpoDatabase(name: string): Promise<AppDatabase> {
  const main = await openDatabaseAsync(name);
  await main.execAsync('PRAGMA journal_mode = WAL;');
  await main.execAsync(CONNECTION_PRAGMAS);

  return {
    ...toExecutor(main),
    async transaction<T>(task: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      const conn = await openDatabaseAsync(name, { useNewConnection: true });
      try {
        await conn.execAsync(CONNECTION_PRAGMAS);
        await conn.execAsync('BEGIN IMMEDIATE');
        try {
          const result = await task(toExecutor(conn));
          await conn.execAsync('COMMIT');
          return result;
        } catch (error) {
          try {
            await conn.execAsync('ROLLBACK');
          } catch {
            // SQLite geri almayı zaten yapmış olabilir; asıl hatayı koru.
          }
          throw error;
        }
      } finally {
        await conn.closeAsync();
      }
    },
    close: () => main.closeAsync(),
  };
}
