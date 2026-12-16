/**
 * Uygulamanın veritabanına eriştiği küçük arayüz.
 * Uygulamada expo-sqlite (expoDatabase.ts), testlerde Node'un yerleşik SQLite'ı ile uygulanır.
 * Böylece aynı SQL ve kurallar cihaza ihtiyaç duymadan test edilebilir.
 *
 * Her sorgu parametreli çalışır; kullanıcı metni asla SQL'e birleştirilmez.
 */

export type SqlValue = string | number | null;

export type RunResult = {
  /** Etkilenen satır sayısı. */
  changes: number;
};

export interface SqlExecutor {
  /** Parametresiz, birden fazla ifade içerebilen SQL (şema gibi). */
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<RunResult>;
  getAll<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  getFirst<T>(sql: string, params?: readonly SqlValue[]): Promise<T | null>;
}

export interface AppDatabase extends SqlExecutor {
  /**
   * Görevi tek transaction içinde çalıştırır: hepsi kaydedilir ya da hiçbiri.
   * Görev içindeki tüm sorgular verilen `tx` üzerinden yapılmalıdır.
   */
  transaction<T>(task: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
