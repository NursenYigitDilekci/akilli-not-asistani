import { createPendingInputFromDraft, getDraft, saveDraft } from '../draftRepository';
import { createPendingInput, listPendingInputs, searchOpenInputs } from '../noteInputRepository';
import type { AppDatabase } from '../database';
import { migrate } from '../schema';
import { openNodeDatabase } from '../testing/nodeDatabase';

const T0 = '2026-12-25T10:00:00.000Z';
let db: AppDatabase;

beforeEach(async () => {
  db = openNodeDatabase();
  await migrate(db, () => T0);
});

describe('taslak (ADR-031)', () => {
  it('saklanır, güncellenir ve boş metinle silinir', async () => {
    expect(await getDraft(db)).toBe('');
    await saveDraft(db, 'Yarım kalan ');
    await saveDraft(db, 'Yarım kalan metin');
    expect(await getDraft(db)).toBe('Yarım kalan metin');
    await saveDraft(db, '');
    expect(await getDraft(db)).toBe('');
  });

  it('giriş kaydedilince silinir; kayıt başarısızsa kalır', async () => {
    await saveDraft(db, 'Süt al');
    await expect(
      createPendingInputFromDraft(db, { id: 'a', rawText: ' ', createdAt: T0 }),
    ).rejects.toThrow();
    expect(await getDraft(db)).toBe('Süt al');
    await createPendingInputFromDraft(db, { id: 'a', rawText: 'Süt al', createdAt: T0 });
    expect(await getDraft(db)).toBe('');
    expect(await listPendingInputs(db)).toHaveLength(1);
  });
});

it('arama bekleyen ve işlenemeyen girişleri bulur, işlenmişi bulmaz (ADR-031)', async () => {
  for (const id of ['a', 'b', 'c']) {
    await createPendingInput(db, { id, rawText: `İlk pano ${id}`, createdAt: T0 });
  }
  await db.run("UPDATE note_inputs SET status = 'failed' WHERE id = 'b'");
  await db.run("UPDATE note_inputs SET status = 'processed', processed_at = ? WHERE id = 'c'", [T0]);
  expect((await searchOpenInputs(db, 'ilk PANO')).map((i) => i.id).sort()).toEqual(['a', 'b']);
  expect(await searchOpenInputs(db, 'yok')).toEqual([]);
  expect(await searchOpenInputs(db, ' ')).toEqual([]);
});
