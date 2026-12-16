import { outcomeMessage, processorLabel } from '../outcomeMessage';

describe('outcomeMessage', () => {
  it('mock işlemciyi «simülasyon» olarak etiketler', () => {
    expect(processorLabel('mock')).toBe('simülasyon');
  });

  it('oluşturulan not sayısını ve Gelen Kutusu payını simülasyon etiketiyle gösterir', () => {
    expect(
      outcomeMessage({ kind: 'applied', inputId: 'x', created: 3, inInbox: 0 }, 'mock'),
    ).toEqual({ kind: 'info', text: 'Son işlem (simülasyon): 3 not oluşturuldu.' });
    expect(
      outcomeMessage({ kind: 'applied', inputId: 'x', created: 2, inInbox: 1 }, 'mock'),
    ).toEqual({
      kind: 'info',
      text: "Son işlem (simülasyon): 2 not oluşturuldu (1 tanesi Gelen Kutusu'nda).",
    });
  });

  it('işlenemeyen giriş için hata, atılan sonuç ve başlangıç için mesaj yok', () => {
    expect(
      outcomeMessage({ kind: 'failed', inputId: 'x', reason: 'malformed' }, 'mock')?.kind,
    ).toBe('error');
    expect(outcomeMessage({ kind: 'discarded', inputId: 'x' }, 'mock')).toBeNull();
    expect(outcomeMessage(null, 'mock')).toBeNull();
  });
});
