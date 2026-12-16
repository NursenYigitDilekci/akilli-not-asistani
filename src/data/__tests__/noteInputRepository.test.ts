/// <reference types="node" />
/**
 * @jest-environment node
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AppDatabase } from '../database';
import {
  createPendingInput,
  deleteOpenInput,
  listPendingInputs,
} from '../noteInputRepository';
import { migrate } from '../schema';
import { openNodeDatabase } from '../testing/nodeDatabase';

// Sentetik örnek veriler; gerçek kullanıcı notu değildir.
const T1 = '2026-12-16T10:00:00.000Z';
const T2 = '2026-12-16T10:05:00.000Z';

describe('noteInputRepository', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = openNodeDatabase();
    await migrate(db, () => T1);
  });

  afterEach(async () => {
    await db.close();
  });

  it('girişi ham metniyle bekleyen olarak kaydeder (FR-02, FR-04)', async () => {
    await createPendingInput(db, { id: 'a', rawText: ' Süt al, mail at ', createdAt: T1 });
    expect(await listPendingInputs(db)).toEqual([
      {
        id: 'a',
        rawText: ' Süt al, mail at ',
        status: 'pending',
        createdAt: T1,
        attemptCount: 0,
        lastError: null,
      },
    ]);
  });

  it('boş veya yalnız boşluk içeren girişi reddeder ve kayıt oluşturmaz (AC-14)', async () => {
    await expect(createPendingInput(db, { id: 'a', rawText: '   ', createdAt: T1 })).rejects.toThrow();
    expect(await listPendingInputs(db)).toEqual([]);
  });

  it('aynı kimlikle ikinci kayıt mükerrer giriş oluşturmaz (AC-15)', async () => {
    await createPendingInput(db, { id: 'a', rawText: 'Süt al', createdAt: T1 });
    await createPendingInput(db, { id: 'a', rawText: 'Süt al', createdAt: T2 });
    expect(await listPendingInputs(db)).toHaveLength(1);
  });

  it('en yeni girişi önce listeler', async () => {
    await createPendingInput(db, { id: 'a', rawText: 'Birinci', createdAt: T1 });
    await createPendingInput(db, { id: 'b', rawText: 'İkinci', createdAt: T2 });
    expect((await listPendingInputs(db)).map((i) => i.id)).toEqual(['b', 'a']);
  });

  it('bekleyen girişi siler; olmayanı silmek false döner (D-01, AC-23)', async () => {
    await createPendingInput(db, { id: 'a', rawText: 'Süt al', createdAt: T1 });
    expect(await deleteOpenInput(db, 'a')).toBe(true);
    expect(await deleteOpenInput(db, 'a')).toBe(false);
    expect(await listPendingInputs(db)).toEqual([]);
  });
});

describe('noteInputRepository — yeniden açılış (AC-20)', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'akilli-not-test-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('bekleyen girişler ve silme kararı kapatıp açınca korunur', async () => {
    const path = join(dir, 'test.db');
    const first = openNodeDatabase(path);
    await migrate(first, () => T1);
    await createPendingInput(first, { id: 'a', rawText: 'Kalacak', createdAt: T1 });
    await createPendingInput(first, { id: 'b', rawText: 'Silinecek', createdAt: T2 });
    await deleteOpenInput(first, 'b');
    await first.close();

    const second = openNodeDatabase(path);
    await migrate(second, () => T1);
    expect((await listPendingInputs(second)).map((i) => i.rawText)).toEqual(['Kalacak']);
    await second.close();
  });
});
