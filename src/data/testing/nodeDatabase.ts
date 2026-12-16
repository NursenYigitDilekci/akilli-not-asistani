/// <reference types="node" />
/**
 * YALNIZ TESTLER İÇİN: AppDatabase arayüzünü Node'un yerleşik SQLite modülüyle uygular.
 * Uygulama kodu bu dosyayı import etmemelidir (cihazda node:sqlite yoktur).
 */
import { DatabaseSync } from 'node:sqlite';

import type { AppDatabase, SqlExecutor, SqlValue } from '../database';

function toExecutor(db: DatabaseSync): SqlExecutor {
  return {
    exec: async (sql) => {
      db.exec(sql);
    },
    run: async (sql, params: readonly SqlValue[] = []) => {
      const result = db.prepare(sql).run(...params);
      return { changes: Number(result.changes) };
    },
    getAll: async <T>(sql: string, params: readonly SqlValue[] = []) =>
      db.prepare(sql).all(...params) as T[],
    getFirst: async <T>(sql: string, params: readonly SqlValue[] = []) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
  };
}

/** `path` verilmezse bellek içi veritabanı açar. Dosya yolu, yeniden açılış testleri içindir. */
export function openNodeDatabase(path = ':memory:'): AppDatabase {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  const executor = toExecutor(db);

  return {
    ...executor,
    async transaction<T>(task: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = await task(executor);
        db.exec('COMMIT');
        return result;
      } catch (error) {
        if (db.isTransaction) {
          db.exec('ROLLBACK');
        }
        throw error;
      }
    },
    close: async () => {
      db.close();
    },
  };
}
