import { MAX_NOTES_PER_INPUT } from '../processor';
import { validateProcessorOutput } from '../validateOutput';
import { validateProcessRequest } from '../../../supabase/functions/_shared/noteContract';

const IDS = new Set(['c-market', 'c-ev']);
const MALFORMED = { ok: false, error: 'malformed' };

describe('validateProcessorOutput', () => {
  it('geçerli yanıtı kabul eder, metni kırpar', () => {
    expect(
      validateProcessorOutput({ notes: [{ text: '  Süt al ', categoryId: 'c-market' }] }, IDS),
    ).toEqual({ ok: true, notes: [{ text: 'Süt al', categoryId: 'c-market', kind: 'note', dueDate: null, suggestedCategory: null }] });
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
    ).toEqual({ ok: true, notes: [{ text: 'Süt al', categoryId: 'c-market', kind: 'note', dueDate: null, suggestedCategory: null }] });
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
        { text: 'A', categoryId: null, kind: 'note', dueDate: null, suggestedCategory: null },
        { text: 'B', categoryId: null, kind: 'note', dueDate: null, suggestedCategory: null },
        { text: 'C', categoryId: null, kind: 'note', dueDate: null, suggestedCategory: null },
        { text: 'D', categoryId: null, kind: 'note', dueDate: null, suggestedCategory: null },
        { text: 'E', categoryId: 'c-ev', kind: 'note', dueDate: null, suggestedCategory: null },
      ],
    });
  });

  it('Gelen Kutusu kimliği geçerli listede değilse o da null olur', () => {
    expect(validateProcessorOutput({ notes: [{ text: 'A', categoryId: 'inbox' }] }, IDS)).toEqual({
      ok: true,
      notes: [{ text: 'A', categoryId: null, kind: 'note', dueDate: null, suggestedCategory: null }],
    });
  });

  it('fazladan alanları yok sayar', () => {
    expect(
      validateProcessorOutput(
        { notes: [{ text: 'A', categoryId: 'c-ev', newCategory: 'Okul' }], command: 'rm' },
        IDS,
      ),
    ).toEqual({ ok: true, notes: [{ text: 'A', categoryId: 'c-ev', kind: 'note', dueDate: null, suggestedCategory: null }] });
  });
});

describe('validateProcessorOutput — tür ve tarih (ADR-018)', () => {
  it('görev ve geçerli tarihi kabul eder', () => {
    expect(
      validateProcessorOutput(
        { notes: [{ text: 'Zehra’ya mail at', categoryId: 'c-ev', kind: 'task', dueDate: '2026-12-25', suggestedCategory: null }] },
        IDS,
      ),
    ).toEqual({
      ok: true,
      notes: [{ text: 'Zehra’ya mail at', categoryId: 'c-ev', kind: 'task', dueDate: '2026-12-25', suggestedCategory: null }],
    });
  });

  it('bilinmeyen tür not olur; geçersiz tarih boş kalır, not düşmez', () => {
    const result = validateProcessorOutput(
      {
        notes: [
          { text: 'A', categoryId: null, kind: 'etkinlik', dueDate: '2026-02-30', suggestedCategory: null },
          { text: 'B', categoryId: null, kind: 'TASK', dueDate: '25.12.2026' },
          { text: 'C', categoryId: null, kind: 'task', dueDate: 20261225 },
          { text: 'D', categoryId: null, kind: 'task', dueDate: '1999-01-01', suggestedCategory: null },
        ],
      },
      IDS,
    );
    expect(result).toEqual({
      ok: true,
      notes: [
        { text: 'A', categoryId: null, kind: 'note', dueDate: null, suggestedCategory: null },
        { text: 'B', categoryId: null, kind: 'note', dueDate: null, suggestedCategory: null },
        { text: 'C', categoryId: null, kind: 'task', dueDate: null, suggestedCategory: null },
        { text: 'D', categoryId: null, kind: 'task', dueDate: null, suggestedCategory: null },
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

describe('validateProcessorOutput — kategori önerisi (BL-07)', () => {
  it('yalnız Gelen Kutusu notunda, kısa ve tek satırlık öneriyi tutar', () => {
    const result = validateProcessorOutput(
      {
        notes: [
          { text: 'A', categoryId: null, suggestedCategory: '  Sağlık ' },
          { text: 'B', categoryId: 'c-ev', suggestedCategory: 'Spor' },
          { text: 'C', categoryId: null, suggestedCategory: 'x'.repeat(41) },
          { text: 'D', categoryId: null, suggestedCategory: 'İki\nsatır' },
          { text: 'E', categoryId: null, suggestedCategory: '   ' },
          { text: 'F', categoryId: null, suggestedCategory: 5 },
          { text: 'G', categoryId: 'uydurma', suggestedCategory: 'Okul' },
        ],
      },
      IDS,
    );
    expect(result.ok && result.notes.map((note) => note.suggestedCategory)).toEqual([
      'Sağlık',
      null,
      null,
      null,
      null,
      null,
      'Okul',
    ]);
  });
});

describe('validateProcessRequest — düzeltme örnekleri (BL-08)', () => {
  const base = { inputId: 'i1', rawText: 'Süt al', categories: [{ id: 'm', name: 'Market' }] };

  it('geçerli örnekleri geçirir; silinmiş kategoriye ait örneği atlar; boş liste gönderilmez', () => {
    expect(
      validateProcessRequest({
        ...base,
        examples: [
          { text: 'Vitamin al', categoryId: 'm', extra: 1 },
          { text: 'Eski not', categoryId: 'silinmis' },
        ],
      }),
    ).toEqual({ ok: true, request: { ...base, examples: [{ text: 'Vitamin al', categoryId: 'm' }] } });
    expect(validateProcessRequest({ ...base, examples: [] })).toEqual({ ok: true, request: base });
  });

  it.each([
    ['dizi değil', 'x'],
    ['çok fazla', Array.from({ length: 11 }, () => ({ text: 'a', categoryId: 'm' }))],
    ['boş metin', [{ text: ' ', categoryId: 'm' }]],
    ['uzun metin', [{ text: 'a'.repeat(301), categoryId: 'm' }]],
    ['kimlik yok', [{ text: 'a' }]],
  ])('bozuk örnekleri reddeder: %s', (_label, examples) => {
    expect(validateProcessRequest({ ...base, examples })).toEqual({
      ok: false,
      error: 'invalid_examples',
    });
  });
});
