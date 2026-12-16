import { isBlankNoteText } from '../noteInput';

describe('isBlankNoteText', () => {
  it('boş ve yalnız boşluk içeren metni boş sayar (AC-14)', () => {
    expect(isBlankNoteText('')).toBe(true);
    expect(isBlankNoteText('  \n\t ')).toBe(true);
  });

  it('içerikli metni boş saymaz', () => {
    expect(isBlankNoteText(' Süt al ')).toBe(false);
  });
});
