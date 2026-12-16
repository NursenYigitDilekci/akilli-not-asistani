import { categoryNameKey, toTurkishLowerCase, validateCategoryName } from '../categoryName';

describe('validateCategoryName', () => {
  it('boş ve yalnız boşluk içeren adı reddeder', () => {
    expect(validateCategoryName('')).toEqual({ ok: false, error: 'empty' });
    expect(validateCategoryName('   \n\t ')).toEqual({ ok: false, error: 'empty' });
  });

  it('baş/son boşlukları kırpar, iç boşluklara dokunmaz', () => {
    expect(validateCategoryName('  Ev İşleri ')).toEqual({
      ok: true,
      name: 'Ev İşleri',
      key: 'ev işleri',
    });
  });
});

describe('categoryNameKey', () => {
  it('büyük/küçük harf ve baş/son boşluk farkını yok sayar', () => {
    expect(categoryNameKey('Market')).toBe(categoryNameKey('market'));
    expect(categoryNameKey(' Market ')).toBe(categoryNameKey('MARKET'));
  });

  it('Türkçe İ/i ve I/ı harflerini doğru eşler', () => {
    expect(categoryNameKey('İş')).toBe(categoryNameKey('iş'));
    expect(categoryNameKey('IŞIK')).toBe('ışık');
    // Türkçede «I» küçüğü «ı»dır; «Iş» ile «iş» farklı adlardır.
    expect(categoryNameKey('Iş')).not.toBe(categoryNameKey('iş'));
  });
});

describe('toTurkishLowerCase', () => {
  it('ayrık yazılmış İ (I + birleşik nokta) da «i» olur', () => {
    expect(toTurkishLowerCase('İş')).toBe('iş');
  });
});
