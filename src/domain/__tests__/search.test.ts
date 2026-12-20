import { matchesSearch, searchTerms } from '../search';

describe('searchTerms', () => {
  it('boşlukları atar ve Türkçe küçük harfe çevirir', () => {
    expect(searchTerms('  İSTANBUL   Işık ')).toEqual(['istanbul', 'ışık']);
  });

  it('boş sorgu kelime üretmez', () => {
    expect(searchTerms('   ')).toEqual([]);
  });
});

describe('matchesSearch', () => {
  it('İ/ı farkını Türkçe kurala göre eşler', () => {
    expect(matchesSearch("İstanbul'a bilet al", searchTerms('istanbul'))).toBe(true);
    expect(matchesSearch('Işıkları kapat', searchTerms('ışık'))).toBe(true);
    expect(matchesSearch('Işıkları kapat', searchTerms('isik'))).toBe(false);
  });

  it('tüm kelimeler gerekir, sıra önemli değil', () => {
    expect(matchesSearch('Zehra’ya mail at', searchTerms('mail zehra'))).toBe(true);
    expect(matchesSearch('Zehra’ya mail at', searchTerms('mail ahmet'))).toBe(false);
  });

  it('kelime parçası eşleşir', () => {
    expect(matchesSearch('Çamaşırları kurut', searchTerms('çamaş'))).toBe(true);
  });

  it('boş sorgu hiçbir şeyle eşleşmez', () => {
    expect(matchesSearch('Süt al', [])).toBe(false);
  });
});
