/// <reference types="node" />
/**
 * @jest-environment node
 */
import { getAiConsentAt, hasAiConsent, setAiConsent } from '../consentRepository';
import type { AppDatabase } from '../database';
import { migrate } from '../schema';
import { openNodeDatabase } from '../testing/nodeDatabase';
import { setSetting } from '../settingsRepository';
import { AI_CONSENT_KEY } from '../../domain/aiConsent';

describe('consentRepository (BL-13)', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db);
  });

  afterEach(async () => {
    await db.close();
  });

  it('varsayılan onay yoktur', async () => {
    expect(await hasAiConsent(db)).toBe(false);
    expect(await getAiConsentAt(db)).toBeNull();
  });

  it('onay verilir ve geri alınır', async () => {
    await setAiConsent(db, '2026-12-21T08:00:00.000Z');
    expect(await hasAiConsent(db)).toBe(true);
    expect(await getAiConsentAt(db)).toBe('2026-12-21T08:00:00.000Z');
    await setAiConsent(db, null);
    expect(await hasAiConsent(db)).toBe(false);
  });

  it('bozuk değer onay sayılmaz', async () => {
    await setSetting(db, AI_CONSENT_KEY, 'evet');
    expect(await hasAiConsent(db)).toBe(false);
  });
});
