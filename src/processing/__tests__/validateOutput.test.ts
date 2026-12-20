import { MAX_NOTES_PER_INPUT } from '../processor';
import { validateProcessorOutput } from '../validateOutput';
import { validateProcessRequest } from '../../../supabase/functions/_shared/noteContract';

const IDS = new Set(['c-market', 'c-ev']);
const MALFORMED = { ok: false, error: 'malformed' };

describe('validateProcessorOutput', () => {
  it('geçerli yanıtı kabul eder, metni kırpar', () => {
    expect(
      validateProcessorOutput({ notes: [{ text: '  Süt al ', categoryId: 'c-market' }] }, IDS),
    ).toEqual({ ok: true, notes: [{ text: 'Süt al', categoryId: 'c-market', kind: 'note', dueDate: null }] });
  });

  it.each([
    ['null', null],
    ['string', 'notes'],
    ['dizi', [{ text: 'Süt al', categoryId: 'c-market' }]],
    ['notes alanı yok', { items: [] }],
    ['notes dizi değil', { notes: { text: 'Süt al' } }],
    ['boş dizi', { notes: [] }],
  ])('yapı bozuksa reddeder: %s', (_label, raw) => {
    expect(validateProcessorOutput(raw, IDS)).toEqual(MALFORMED);
  });

  it(`${MAX_NOTES_PER_INPUT}'den fazla notu bozuk sayar`, () => {
    const notes = Array.from({ length: MAX_NOTES_PER_INPUT + 1 }, (_, i) => ({
      text: `Not ${i}`,
      categoryId: null,
    }));
    expect(validateProcessorOutput({ notes }, IDS)).toEqual(MALFORMED);
    expect(validateProcessorOutput({ notes: notes.slice(1) }, IDS)).toMatchObject({ ok: true });
  });

  it('metni geçersiz öğeleri atar, geçerlileri uygular (kısmi geçersiz, D-03)', () => {
    expect(
      validateProcessorOutput(
        {
          notes: [
            { text: 'Süt al', categoryId: 'c-market' },
            { text: '   ', categoryId: 'c-ev' },
            { text: 42, categoryId: 'c-ev' },
            'düz metin',
            null,
          ],
        },
        IDS,
      ),
    ).toEqual({ ok: true, notes: [{ text: 'Süt al', categoryId: 'c-market', kind: 'note', dueDate: null }] });
  });

  it('hiç geçerli metin kalmazsa bozuk sayar', () => {
    expect(validateProcessorOutput({ notes: [{ text: ' ' }, { text: null }] }, IDS)).toEqual(
      MALFORMED,
    );
  });

  it('bilinmeyen, eksik veya string olmayan kategori kimliği Gelen Kutusu olur (AC-24)', () => {
    expect(
      validateProcessorOutput(
        {
          notes: [
            { text: 'A', categoryId: 'uydurma-kategori' },
            { text: 'B' },
            { text: 'C', categoryId: 7 },
            { text: 'D', categoryId: null },
            { text: 'E', categoryId: 'c-ev' },
          ],
        },
        IDS,
      ),
    ).toEqual({
      ok: true,
      notes: [
        { text: 'A', categoryId: null, kind: 'note', dueDate: null },
        { text: 'B', categoryId: null, kind: 'note', dueDate: null },
        { text: 'C', categoryId: null, kind: 'note', dueDate: null },
        { text: 'D', categoryId: null, kind: 'note', dueDate: null },
        { text: 'E', categoryId: 'c-ev', kind: 'note', dueDate: null },
      ],
    });
  });

  it('Gelen Kutusu kimliği geçerli listede değilse o da null olur', () => {
    expect(validateProcessorOutput({ notes: [{ text: 'A', categoryId: 'inbox' }] }, IDS)).toEqual({
      ok: true,
      notes: [{ text: 'A', categoryId: null, kind: 'note', dueDate: null }],
    });
  });

  it('fazladan alanları yok sayar', () => {
    expect(
      validateProcessorOutput(
        { notes: [{ text: 'A', categoryId: 'c-ev', newCategory: 'Okul' }], command: 'rm' },
        IDS,
      ),
    ).toEqual({ ok: true, notes: [{ text: 'A', categoryId: 'c-ev', kind: 'note', dueDate: null }] });
  });
});

describe('validateProcessorOutput — tür ve tarih (ADR-018)', () => {
  it('görev ve geçerli tarihi kabul eder', () => {
    expect(
      validateProcessorOutput(
        { notes: [{ text: 'Zehra’ya mail at', categoryId: 'c-ev', kind: 'task', dueDate: '2026-12-25' }] },
        IDS,
      ),
    ).toEqual({
      ok: true,
      notes: [{ text: 'Zehra’ya mail at', categoryId: 'c-ev', kind: 'task', dueDate: '2026-12-25' }],
    });
  });

  it('bilinmeyen tür not olur; geçersiz tarih boş kalır, not düşmez', () => {
    const result = validateProcessorOutput(
      {
        notes: [
          { text: 'A', categoryId: null, kind: 'etkinlik', dueDate: '2026-02-30' },
          { text: 'B', categoryId: null, kind: 'TASK', dueDate: '25.12.2026' },
          { text: 'C', categoryId: null, kind: 'task', dueDate: 20261225 },
          { text: 'D', categoryId: null, kind: 'task', dueDate: '1999-01-01' },
        ],
      },
      IDS,
    );
    expect(result).toEqual({
      ok: true,
      notes: [
        { text: 'A', categoryId: null, kind: 'note', dueDate: null },
        { text: 'B', categoryId: null, kind: 'note', dueDate: null },
        { text: 'C', categoryId: null, kind: 'task', dueDate: null },
        { text: 'D', categoryId: null, kind: 'task', dueDate: null },
      ],
    });
  });
});

describe('validateProcessRequest — bugünün tarihi (ADR-018)', () => {
  const base = { inputId: 'i1', rawText: 'Süt al', categories: [] };

  it('tarih yoksa eski istemci gibi kabul eder', () => {
    expect(validateProcessRequest(base)).toEqual({ ok: true, request: base });
  });

  it('geçerli tarihi geçirir, geçersizi reddeder', () => {
    expect(validateProcessRequest({ ...base, today: '2026-12-20' })).toEqual({
      ok: true,
      request: { ...base, today: '2026-12-20' },
    });
    expect(validateProcessRequest({ ...base, today: '20.12.2026' })).toEqual({
      ok: false,
      error: 'invalid_today',
    });
  });
});
