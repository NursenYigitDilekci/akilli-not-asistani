import { outcomeMessage, processorLabel } from '../outcomeMessage';

describe('outcomeMessage', () => {
  it('mock işlemciyi «simülasyon» olarak etiketler', () => {
    expect(processorLabel('mock')).toBe('simülasyon');
  });

  it('oluşturulan not sayısını ve Gelen Kutusu payını simülasyon etiketiyle gösterir', () => {
    expect(
      outcomeMessage({ kind: 'applied', inputId: 'x', created: 3, inInbox: 0, noteIds: [] }, 'simülasyon'),
    ).toEqual({ kind: 'info', text: 'Simülasyon: 3 not oluşturuldu.' });
    expect(
      outcomeMessage({ kind: 'applied', inputId: 'x', created: 2, inInbox: 1, noteIds: [] }, 'simülasyon'),
    ).toEqual({
      kind: 'info',
      text: "Simülasyon: 2 not oluşturuldu (1 tanesi Gelen Kutusu'nda).",
    });
  });

  it('gerçek AI sonucunda teknik etiket yoktur', () => {
    expect(
      outcomeMessage({ kind: 'applied', inputId: 'x', created: 3, inInbox: 0, noteIds: [] }, 'AI')?.text,
    ).toBe('3 not oluşturuldu.');
  });

  it('işlenemeyen giriş için hata, atılan sonuç ve başlangıç için mesaj yok', () => {
    expect(
      outcomeMessage({ kind: 'failed', inputId: 'x', reason: 'malformed' }, 'simülasyon')?.kind,
    ).toBe('error');
    expect(outcomeMessage({ kind: 'discarded', inputId: 'x' }, 'simülasyon')).toBeNull();
    expect(outcomeMessage(null, 'simülasyon')).toBeNull();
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
        'simülasyon',
      ),
    ).toEqual({
      kind: 'error',
      text: 'Simülasyon: İşlem zaman aşımına uğradı. Kısa süre sonra tekrar denenecek (1/3).',
    });
  });

  it('uzak işlemci yalnız sunucu Claude bildirdiğinde «AI» olarak etiketlenir', () => {
    expect(processorLabel('remote', 'claude')).toBe('AI');
    expect(processorLabel('remote', 'mock')).toBe('sunucu simülasyonu');
    expect(processorLabel('remote')).toBe('sunucu');
  });
});

describe('outcomeMessage — P4', () => {
  it('oturum yok/izin yok için bekleme mesajı verir', () => {
    expect(
      outcomeMessage({ kind: 'blocked', inputId: 'x', reason: 'signed_out' }, 'sunucu'),
    ).toEqual({
      kind: 'error',
      text: 'Yazdıkların kaydedildi, telefonunda bekliyor. Kategorilere ayrılmaları için giriş yap.',
    });
    expect(
      outcomeMessage({ kind: 'blocked', inputId: 'x', reason: 'forbidden' }, 'sunucu')?.text,
    ).toContain('izni yok');
  });
});
