import { MAX_NOTES_PER_INPUT } from '../processor';
import { validateProcessorOutput } from '../validateOutput';

const IDS = new Set(['c-market', 'c-ev']);
const MALFORMED = { ok: false, error: 'malformed' };

describe('validateProcessorOutput', () => {
  it('geçerli yanıtı kabul eder, metni kırpar', () => {
    expect(
      validateProcessorOutput({ notes: [{ text: '  Süt al ', categoryId: 'c-market' }] }, IDS),
    ).toEqual({ ok: true, notes: [{ text: 'Süt al', categoryId: 'c-market' }] });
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
    ).toEqual({ ok: true, notes: [{ text: 'Süt al', categoryId: 'c-market' }] });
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
        { text: 'A', categoryId: null },
        { text: 'B', categoryId: null },
        { text: 'C', categoryId: null },
        { text: 'D', categoryId: null },
        { text: 'E', categoryId: 'c-ev' },
      ],
    });
  });

  it('Gelen Kutusu kimliği geçerli listede değilse o da null olur', () => {
    expect(validateProcessorOutput({ notes: [{ text: 'A', categoryId: 'inbox' }] }, IDS)).toEqual({
      ok: true,
      notes: [{ text: 'A', categoryId: null }],
    });
  });

  it('fazladan alanları yok sayar', () => {
    expect(
      validateProcessorOutput(
        { notes: [{ text: 'A', categoryId: 'c-ev', newCategory: 'Okul' }], command: 'rm' },
        IDS,
      ),
    ).toEqual({ ok: true, notes: [{ text: 'A', categoryId: 'c-ev' }] });
  });
});
