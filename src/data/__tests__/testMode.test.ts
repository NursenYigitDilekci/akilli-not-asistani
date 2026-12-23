/// <reference types="node" />
/**
 * @jest-environment node
 */
import type { AppDatabase } from '../database';
import { finishOnboarding, getOnboardingData } from '../onboardingRepository';
import { migrate } from '../schema';
import {
  DATABASE_NAME,
  databaseName,
  prepareTestDatabase,
  readTestRunId,
  TEST_DATABASE_NAME,
} from '../testMode';
import { openNodeDatabase } from '../testing/nodeDatabase';

describe('boş test modu', () => {
  it('yalnız geliştirmede ve kimlik verilmişse ayrı veritabanı açar', () => {
    expect(databaseName(readTestRunId(true, '1'))).toBe(TEST_DATABASE_NAME);
    expect(databaseName(readTestRunId(true, undefined))).toBe(DATABASE_NAME);
    expect(databaseName(readTestRunId(true, ''))).toBe(DATABASE_NAME);
    expect(databaseName(readTestRunId(false, '1'))).toBe(DATABASE_NAME);
    expect(TEST_DATABASE_NAME).not.toBe(DATABASE_NAME);
  });

  it('yeni çalıştırmada boşaltır, aynı çalıştırmada veriyi korur', async () => {
    const db: AppDatabase = openNodeDatabase();
    try {
      await migrate(db);
      await prepareTestDatabase(db, '1');
      await finishOnboarding(db);
      await prepareTestDatabase(db, '1');
      expect((await getOnboardingData(db)).finished).toBe(true);
      await prepareTestDatabase(db, '2');
      expect((await getOnboardingData(db)).finished).toBe(false);
    } finally {
      await db.close();
    }
  });
});
