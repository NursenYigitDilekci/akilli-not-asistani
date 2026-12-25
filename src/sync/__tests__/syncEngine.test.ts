/// <reference types="node" />
/**
 * @jest-environment node
 */
import type { AppDatabase } from '../../data/database';
import { createCategory, deleteCategory, renameCategory } from '../../data/categoryRepository';
import { wipeLocalData } from '../../data/localDataRepository';
import {
  deleteNote,
  getNote,
  moveNote,
  setNoteKind,
  setNotePinned,
  setNoteReminder,
  updateNoteText,
} from '../../data/noteRepository';
import { INBOX_CATEGORY_ID, migrate } from '../../data/schema';
import { countTrash, restoreNotes } from '../../data/trashRepository';
import { openNodeDatabase } from '../../data/testing/nodeDatabase';
import {
  disableSync,
  enableSync,
  getSyncStatus,
  resetSyncBinding,
  syncOnce,
  type SyncDeps,
} from '../syncEngine';
import { applyRemoteRecords, countOutbox, getSyncValue, SYNC_KEYS } from '../syncRepository';
import { parseRemoteRow } from '../syncTypes';
import { createFakeSyncServer } from '../testing/fakeSyncServer';

// Sentetik veriler; gerçek kullanıcı notu değildir.
const USER = 'kullanici-1';
let clock = Date.parse('2026-12-21T09:00:00.000Z');
const now = () => new Date((clock += 1000)).toISOString();

async function device(): Promise<AppDatabase> {
  const db = openNodeDatabase();
  await migrate(db);
  return db;
}

async function addNote(db: AppDatabase, id: string, text: string, categoryId: string) {
  const at = now();
  await db.run(
    'INSERT INTO notes (id, text, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [id, text, categoryId, at, at],
  );
}

/** Değişikliğin zamanını testte belirler (tetikleyici gerçek saati kullanır). */
async function stamp(db: AppDatabase, table: 'notes' | 'categories', id: string, at: string) {
  await db.run(`UPDATE ${table} SET modified_at = ? WHERE id = ?`, [at, id]);
}

async function notes(db: AppDatabase) {
  return db.getAll<{ id: string; text: string; category_id: string }>(
    'SELECT id, text, category_id FROM notes ORDER BY id',
  );
}

async function categoryNames(db: AppDatabase) {
  return (
    await db.getAll<{ name: string }>(
      'SELECT name FROM categories WHERE is_inbox = 0 ORDER BY name',
    )
  ).map((row) => row.name);
}

describe('bulut eşitleme (BL-11)', () => {
  let server: ReturnType<typeof createFakeSyncServer>;
  let a: AppDatabase;
  let b: AppDatabase;

  function deps(db: AppDatabase, userId: string | null = USER): SyncDeps {
    return {
      db,
      remote: server.remoteFor(userId ?? 'yok'),
      getUserId: async () => userId,
      now,
    };
  }

  beforeEach(async () => {
    server = createFakeSyncServer();
    a = await device();
    b = await device();
  });

  afterEach(async () => {
    await a.close();
    await b.close();
  });

  it('kapalıyken hiçbir şey yapmaz; oturum yoksa signed_out', async () => {
    expect(await syncOnce(deps(a))).toEqual({ kind: 'disabled' });
    await enableSync(a, USER);
    expect(await syncOnce(deps(a, null))).toEqual({ kind: 'signed_out' });
    expect(server.pushCalls()).toBe(0);
  });

  it('ilk açılışta mevcut notlar gönderilir, ikinci cihaza gelir; Gelen Kutusu gönderilmez', async () => {
    await createCategory(a, { id: 'market', name: 'Market', createdAt: now() });
    await addNote(a, 'n1', 'Süt al', 'market');
    await addNote(a, 'n2', 'Belirsiz düşünce', INBOX_CATEGORY_ID);
    await enableSync(a, USER);
    expect(await syncOnce(deps(a))).toMatchObject({ kind: 'ok', pushed: 3 });
    expect(await countOutbox(a)).toBe(0);

    await enableSync(b, USER);
    expect(await syncOnce(deps(b))).toMatchObject({ kind: 'ok', pulled: 3 });
    expect(await categoryNames(b)).toEqual(['Market']);
    expect(await notes(b)).toEqual([
      { id: 'n1', text: 'Süt al', category_id: 'market' },
      { id: 'n2', text: 'Belirsiz düşünce', category_id: INBOX_CATEGORY_ID },
    ]);
    // Gelen değişiklik geri gönderilmez.
    expect(await countOutbox(b)).toBe(0);
  });

  it('düzenleme ve taşıma diğer cihaza geçer', async () => {
    await createCategory(a, { id: 'market', name: 'Market', createdAt: now() });
    await createCategory(a, { id: 'ev', name: 'Ev', createdAt: now() });
    await addNote(a, 'n1', 'Süt al', 'market');
    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    await syncOnce(deps(b));

    await updateNoteText(b, 'n1', 'Süt ve yumurta al', now());
    await moveNote(b, 'n1', 'ev', now());
    await syncOnce(deps(b));
    await syncOnce(deps(a));
    expect(await notes(a)).toEqual([{ id: 'n1', text: 'Süt ve yumurta al', category_id: 'ev' }]);
  });

  it('görev hatırlatması diğer cihaza geçer; kaldırılınca orada da kalkar (BL-21)', async () => {
    const remindAt = async (db: AppDatabase) => (await getNote(db, 'n1'))?.remindAt;
    await addNote(a, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    await setNoteKind(a, 'n1', 'task', now());
    await setNoteReminder(a, 'n1', '2030-01-01T09:00', new Date(clock));
    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    await syncOnce(deps(b));
    expect(await remindAt(b)).toBe('2030-01-01T09:00');

    await setNoteReminder(b, 'n1', null, new Date(clock));
    await syncOnce(deps(b));
    await syncOnce(deps(a));
    expect(await remindAt(a)).toBeNull();
  });

  it('hatırlatmayı bilmeyen eski sürümün kaydı yereldeki hatırlatmayı silmez', async () => {
    await addNote(a, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    await setNoteKind(a, 'n1', 'task', now());
    await setNoteReminder(a, 'n1', '2030-01-01T09:00', new Date(clock));
    const old = parseRemoteRow({
      entity: 'note',
      id: 'n1',
      modified_at: '2031-01-01T00:00:00.000Z',
      deleted: false,
      server_seq: 1,
      data: {
        text: 'Süt ve ekmek al',
        categoryId: INBOX_CATEGORY_ID,
        createdAt: now(),
        updatedAt: now(),
        kind: 'task',
      },
    });
    expect(old).not.toBeNull();
    await applyRemoteRecords(a, old === null ? [] : [old.record], now());
    expect(await getNote(a, 'n1')).toMatchObject({
      text: 'Süt ve ekmek al',
      remindAt: '2030-01-01T09:00',
    });
  });

  it('silinen not diğer cihazdan da silinir ve geri gelmez (silme kazanır)', async () => {
    await addNote(a, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    await syncOnce(deps(b));

    // B düzenler (daha yeni), A siler (daha eski) — yine de silme kazanır.
    await updateNoteText(b, 'n1', 'Süt al hemen', now());
    await stamp(b, 'notes', 'n1', '2030-01-01T00:00:00.000Z');
    await deleteNote(a, 'n1');
    await syncOnce(deps(a));
    await syncOnce(deps(b));
    await syncOnce(deps(a));
    expect(await notes(a)).toEqual([]);
    expect(await notes(b)).toEqual([]);
    expect(server.rows.get(`${USER}|note|n1`)?.deleted).toBe(true);
  });

  it('öne çıkarma eşitlenir; alanı bilmeyen eski sürümün kaydı yereldekini silmez (ADR-033)', async () => {
    const pin = (db: AppDatabase) =>
      db.getFirst<{ pinned_at: string | null }>("SELECT pinned_at FROM notes WHERE id = 'n1'");
    await addNote(a, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    const pinnedAt = now();
    await setNotePinned(a, 'n1', true, pinnedAt);
    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    await syncOnce(deps(b));
    expect(await pin(b)).toEqual({ pinned_at: pinnedAt });

    const old = parseRemoteRow({
      entity: 'note',
      id: 'n1',
      modified_at: '2030-01-01T00:00:00.000Z',
      deleted: false,
      server_seq: 99,
      data: { text: 'Süt al hemen', categoryId: INBOX_CATEGORY_ID, createdAt: pinnedAt, updatedAt: pinnedAt, kind: 'note' },
    });
    await applyRemoteRecords(b, old === null ? [] : [old.record], now());
    expect((await notes(b))[0].text).toBe('Süt al hemen');
    expect(await pin(b)).toEqual({ pinned_at: pinnedAt });
  });

  it('silme «Geri al» ile alınırsa not yeni kimlikle iki cihazda da durur (ADR-031)', async () => {
    await addNote(a, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    await syncOnce(deps(b));

    await deleteNote(a, 'n1');
    await syncOnce(deps(a)); // Silme, geri almadan önce sunucuya gitmiş olabilir.
    await syncOnce(deps(b));
    expect(await notes(b)).toEqual([]);
    expect(await countTrash(b)).toBe(0); // Çöp kutusu yalnız silinen telefondadır.
    await restoreNotes(a, ['n1'], () => 'n2');
    await syncOnce(deps(a));
    await syncOnce(deps(b));
    await syncOnce(deps(a));
    const expected = [{ id: 'n2', text: 'Süt al', category_id: INBOX_CATEGORY_ID }];
    expect(await notes(a)).toEqual(expected);
    expect(await notes(b)).toEqual(expected);
  });

  it('eski sürümden «Kategorisiz» adlı kategori gelirse sistem bölümü bozulmaz (ADR-032)', async () => {
    await createCategory(a, { id: 'k', name: 'Market', createdAt: '2020-01-01T00:00:00.000Z' });
    await addNote(a, 'n1', 'Süt al', 'k');
    await applyRemoteRecords(
      a,
      [
        {
          entity: 'category',
          id: 'k',
          modifiedAt: '2030-01-01T00:00:00.000Z',
          deleted: false,
          data: { name: 'Kategorisiz', createdAt: '2020-01-01T00:00:00.000Z' },
        },
      ],
      now(),
    );
    expect(await categoryNames(a)).toEqual(['Market']);
    expect(await a.getFirst('SELECT name FROM categories WHERE is_inbox = 1')).toEqual({
      name: 'Kategorisiz',
    });
    expect((await notes(a))[0].category_id).toBe('k');
  });

  it('çakışmada son yazan kazanır; yerelde daha yeni değişiklik ezilmez', async () => {
    await addNote(a, 'n1', 'İlk', INBOX_CATEGORY_ID);
    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    await syncOnce(deps(b));

    await updateNoteText(a, 'n1', 'A’nın sürümü', now());
    await stamp(a, 'notes', 'n1', '2027-01-01T00:00:00.000Z');
    await updateNoteText(b, 'n1', 'B’nin sürümü (daha yeni)', now());
    await stamp(b, 'notes', 'n1', '2027-01-02T00:00:00.000Z');

    await syncOnce(deps(b));
    await syncOnce(deps(a)); // A çeker: uzaktaki daha yeni → A'nınki ezilir; A'nın eski gönderimi reddedilir.
    await syncOnce(deps(b));
    expect((await notes(a))[0].text).toBe('B’nin sürümü (daha yeni)');
    expect((await notes(b))[0].text).toBe('B’nin sürümü (daha yeni)');
  });

  it('iki cihazda aynı adlı kategori birleşir; notlar kaybolmaz', async () => {
    await createCategory(a, {
      id: 'market-a',
      name: 'Market',
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    await addNote(a, 'na', 'Süt al', 'market-a');
    await createCategory(b, {
      id: 'market-b',
      name: 'market',
      createdAt: '2026-12-05T00:00:00.000Z',
    });
    await addNote(b, 'nb', 'Ekmek al', 'market-b');

    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    expect(await syncOnce(deps(b))).toMatchObject({ kind: 'ok', merged: 1 });
    await syncOnce(deps(a));
    await syncOnce(deps(b));

    for (const db of [a, b]) {
      expect(await categoryNames(db)).toEqual(['Market']);
      expect(await notes(db)).toEqual([
        { id: 'na', text: 'Süt al', category_id: 'market-a' },
        { id: 'nb', text: 'Ekmek al', category_id: 'market-a' },
      ]);
    }
  });

  it('aynı adlı kategoride yerel daha eskiyse uzaktaki silinir, notu yerele yönlenir', async () => {
    await createCategory(a, {
      id: 'ev-a',
      name: 'Ev',
      createdAt: '2026-12-09T00:00:00.000Z',
    });
    await addNote(a, 'na', 'Çamaşır as', 'ev-a');
    await createCategory(b, {
      id: 'ev-b',
      name: 'EV',
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    await syncOnce(deps(b));
    await syncOnce(deps(a));
    await syncOnce(deps(b));
    for (const db of [a, b]) {
      expect(await categoryNames(db)).toEqual(['EV']);
      expect(await notes(db)).toEqual([{ id: 'na', text: 'Çamaşır as', category_id: 'ev-b' }]);
    }
    expect(server.rows.get(`${USER}|category|ev-a`)?.deleted).toBe(true);
  });

  it('kategori silinince diğer cihazdaki notları Gelen Kutusu’na taşınır', async () => {
    await createCategory(a, { id: 'is', name: 'İş', createdAt: now() });
    await addNote(a, 'n1', 'Rapor yaz', 'is');
    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    await syncOnce(deps(b));

    await deleteCategory(a, 'is');
    await syncOnce(deps(a));
    await syncOnce(deps(b));
    expect(await categoryNames(b)).toEqual([]);
    expect(await notes(b)).toEqual([
      { id: 'n1', text: 'Rapor yaz', category_id: INBOX_CATEGORY_ID },
    ]);
  });

  it('yeniden adlandırma eşitlenir', async () => {
    await createCategory(a, { id: 'is', name: 'İş', createdAt: now() });
    await enableSync(a, USER);
    await syncOnce(deps(a));
    await enableSync(b, USER);
    await syncOnce(deps(b));
    await renameCategory(b, 'is', 'Ofis');
    await syncOnce(deps(b));
    await syncOnce(deps(a));
    expect(await categoryNames(a)).toEqual(['Ofis']);
  });

  it('cihaz başka hesaba bağlıysa veri karışmaz; açıkça yeniden bağlanınca yüklenir', async () => {
    await addNote(a, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    await enableSync(a, USER);
    await syncOnce(deps(a));
    expect(await syncOnce(deps(a, 'kullanici-2'))).toEqual({
      kind: 'other_account',
    });
    expect(await enableSync(a, 'kullanici-2')).toBe('other_account');
    expect(await enableSync(a, 'kullanici-2', { rebind: true })).toBe('enabled');
    expect(await syncOnce(deps(a, 'kullanici-2'))).toMatchObject({
      kind: 'ok',
      pushed: 1,
    });
    // Kullanıcı 1'in verisini kullanıcı 2 göremez (izolasyon).
    const c = await device();
    await enableSync(c, 'kullanici-3');
    await syncOnce(deps(c, 'kullanici-3'));
    expect(await notes(c)).toEqual([]);
    await c.close();
  });

  it('gönderim başarısızsa giden kutusu korunur ve sonra gönderilir', async () => {
    await addNote(a, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    await enableSync(a, USER);
    let fail = true;
    const failing: SyncDeps = {
      ...deps(a),
      remote: server.remoteFor(USER, { failPush: () => fail }),
    };
    expect(await syncOnce(failing)).toMatchObject({ kind: 'error' });
    expect(await countOutbox(a)).toBe(1);
    expect(await getSyncValue(a, SYNC_KEYS.lastError)).not.toBeNull();
    fail = false;
    expect(await syncOnce(failing)).toMatchObject({ kind: 'ok', pushed: 1 });
    expect(await getSyncValue(a, SYNC_KEYS.lastError)).toBeNull();
  });

  it('bozuk uzak satır atlanır, diğerleri uygulanır', async () => {
    server.insertRaw({
      userId: USER,
      entity: 'note',
      id: 'bozuk',
      data: { text: '' },
      modifiedAt: '2026-12-21T09:00:00.000Z',
      deleted: false,
    });
    server.insertRaw({
      userId: USER,
      entity: 'note',
      id: 'iyi',
      data: {
        text: 'Kitap oku',
        categoryId: 'bilinmeyen-kategori',
        createdAt: '2026-12-21T09:00:00.000Z',
        updatedAt: '2026-12-21T09:00:00.000Z',
        kind: 'task',
        dueDate: '2026-13-45',
      },
      modifiedAt: '2026-12-21T09:00:00.000Z',
      deleted: false,
    });
    await enableSync(b, USER);
    await syncOnce(deps(b));
    const rows = await b.getAll<{
      id: string;
      category_id: string;
      kind: string;
      due_date: string | null;
    }>('SELECT id, category_id, kind, due_date FROM notes');
    // Bilinmeyen kategori → Gelen Kutusu (ve düzeltilmiş hali geri gönderilir); bozuk tarih boş.
    expect(rows).toEqual([
      {
        id: 'iyi',
        category_id: INBOX_CATEGORY_ID,
        kind: 'task',
        due_date: null,
      },
    ]);
  });

  it('kapatılınca durur; cihaz verisi silinince eşitleme durumu da silinir', async () => {
    await addNote(a, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    await enableSync(a, USER);
    await disableSync(a);
    expect(await syncOnce(deps(a))).toEqual({ kind: 'disabled' });
    await wipeLocalData(a);
    expect(await notes(a)).toEqual([]);
    expect(await countOutbox(a)).toBe(0);
    expect(await getSyncValue(a, SYNC_KEYS.boundUser)).toBeNull();
  });

  it('hesap silinince bağ çözülür; notlar kalır, başka hesapla açılınca hepsi gönderilir', async () => {
    await addNote(a, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    await enableSync(a, USER);
    expect((await syncOnce(deps(a))).kind).toBe('ok');
    await resetSyncBinding(a);
    expect(await getSyncStatus(a)).toEqual({
      enabled: false,
      boundUser: null,
      lastSyncAt: null,
      lastError: null,
      pending: 0,
    });
    expect(await notes(a)).toHaveLength(1);
    expect(await enableSync(a, 'kullanici-2')).toBe('enabled');
    expect((await getSyncStatus(a)).pending).toBe(1);
  });
});

describe('değişiklik takibi tetikleyicileri (migration 6)', () => {
  let db: AppDatabase;
  beforeEach(async () => {
    db = await device();
  });
  afterEach(async () => {
    await db.close();
  });

  it('ekleme, güncelleme ve silme giden kutusuna yazılır; silme iz bırakır', async () => {
    await addNote(db, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    expect(await countOutbox(db)).toBe(1);
    await updateNoteText(db, 'n1', 'Süt al!', now());
    expect(await countOutbox(db)).toBe(1);
    await deleteNote(db, 'n1');
    expect(await db.getAll('SELECT entity, row_id FROM sync_tombstones')).toEqual([
      { entity: 'note', row_id: 'n1' },
    ]);
  });

  it('düzenleme zamanı, ileri tarihli önceki değerden de ileri gider', async () => {
    await addNote(db, 'n1', 'Süt al', INBOX_CATEGORY_ID);
    await stamp(db, 'notes', 'n1', '2099-01-01T00:00:00.000Z');
    await updateNoteText(db, 'n1', 'Süt al!', now());
    const row = await db.getFirst<{ modified_at: string }>('SELECT modified_at FROM notes');
    expect(row!.modified_at > '2099-01-01T00:00:00.000Z').toBe(true);
    expect(row!.modified_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('Gelen Kutusu takip edilmez', async () => {
    await db.run('UPDATE categories SET name = name WHERE id = ?', [INBOX_CATEGORY_ID]);
    expect(await countOutbox(db)).toBe(0);
  });
});
