import { hintSeenKey, ONBOARDING_DONE_KEY, type HintId } from '../domain/onboarding';
import type { SqlExecutor } from './database';
import { getSetting, setSetting } from './settingsRepository';

export type OnboardingData = {
  /** Kart bitti veya gizlendi. */
  finished: boolean;
  hasCategory: boolean;
  hasInput: boolean;
  /** En az bir giriş nota dönüştü. */
  hasNote: boolean;
};

export async function getOnboardingData(db: SqlExecutor): Promise<OnboardingData> {
  const row = await db.getFirst<{ category: number; input: number; note: number }>(
    `SELECT
       EXISTS (SELECT 1 FROM categories WHERE is_inbox = 0) AS category,
       EXISTS (SELECT 1 FROM note_inputs) AS input,
       EXISTS (SELECT 1 FROM notes) AS note`,
  );
  const hasNote = row?.note === 1;
  return {
    finished: (await getSetting(db, ONBOARDING_DONE_KEY)) !== null,
    hasCategory: row?.category === 1,
    hasInput: hasNote || row?.input === 1,
    hasNote,
  };
}

export async function finishOnboarding(db: SqlExecutor): Promise<void> {
  await setSetting(db, ONBOARDING_DONE_KEY, '1');
}

export async function isHintSeen(db: SqlExecutor, id: HintId): Promise<boolean> {
  return (await getSetting(db, hintSeenKey(id))) !== null;
}

export async function markHintSeen(db: SqlExecutor, id: HintId): Promise<void> {
  await setSetting(db, hintSeenKey(id), '1');
}
