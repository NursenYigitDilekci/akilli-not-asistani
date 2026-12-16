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

describe('outcomeMessage — P3', () => {
  it('tekrar denenecek girişte deneme sayısını gösterir', () => {
    expect(
      outcomeMessage(
        {
          kind: 'retrying',
          inputId: 'x',
          reason: 'timeout',
          attemptCount: 1,
          nextAttemptAt: '2026-12-17T09:00:02.000Z',
        },
        'mock',
      ),
    ).toEqual({
      kind: 'error',
      text: 'Son işlem (simülasyon): İşlem zaman aşımına uğradı. Deneme 1/3; kısa süre sonra tekrar denenecek.',
    });
  });

  it('gerçek işlemci «AI» olarak etiketlenir', () => {
    expect(processorLabel('remote')).toBe('AI');
  });
});
