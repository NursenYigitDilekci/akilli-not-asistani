import {
  createMockProcessor,
  guessCategoryId,
  guessDueDate,
  guessKind,
  MOCK_UNKNOWN_CATEGORY_ID,
  mockProcess,
  splitIntoParts,
} from '../mockProcessor';
import type { ProcessorCategory, ProcessRequest } from '../processor';
import { validateProcessorOutput } from '../validateOutput';

// Sentetik örnek kategoriler ve metinler; gerçek kullanıcı notu değildir.
const CATEGORIES: ProcessorCategory[] = [
  { id: 'c-market', name: 'Market' },
  { id: 'c-is', name: 'İş' },
  { id: 'c-ev', name: 'Ev' },
];
const IDS = new Set(CATEGORIES.map((c) => c.id));

function request(rawText: string, categories = CATEGORIES): ProcessRequest {
  return { inputId: 'input-1', rawText, categories };
}

/**
 * Mock çıktısını uygulamanın kullandığı doğrulayıcıdan geçirir (uçtan uca sözleşme). Bu testler
 * bölme ve kategoriye odaklanır; tür ve tarih ayrı testlerde.
 */
function processAndValidate(rawText: string, categories = CATEGORIES) {
  const result = validateProcessorOutput(
    mockProcess(request(rawText, categories)),
    new Set(categories.map((c) => c.id)),
  );
  return result.ok
    ? { ok: true, notes: result.notes.map(({ text, categoryId }) => ({ text, categoryId })) }
    : result;
}

describe('mock işlemci — PRD örnekleri', () => {
  it('T02: «Süt al» → Market\'te bir not (AC-02)', () => {
    expect(processAndValidate('Süt al')).toEqual({
      ok: true,
      notes: [{ text: 'Süt al', categoryId: 'c-market' }],
    });
  });

  it('T03: üç düşünce → Market, İş, Ev (AC-03)', () => {
    expect(processAndValidate("Süt al, Zehra'ya mail at, çamaşırları kurut")).toEqual({
      ok: true,
      notes: [
        { text: 'Süt al', categoryId: 'c-market' },
        { text: "Zehra'ya mail at", categoryId: 'c-is' },
        { text: 'Çamaşırları kurut', categoryId: 'c-ev' },
      ],
    });
  });

  it('T04: belirsiz düşünce Gelen Kutusu\'na, bilinenler kendi kategorisine (AC-04)', () => {
    expect(processAndValidate('Süt al, kitabı geri ver')).toEqual({
      ok: true,
      notes: [
        { text: 'Süt al', categoryId: 'c-market' },
        { text: 'Kitabı geri ver', categoryId: null },
      ],
    });
  });

  it('T27: «Süt ve ekmek al» tek not (D-05, AC-26)', () => {
    expect(processAndValidate('Süt ve ekmek al')).toEqual({
      ok: true,
      notes: [{ text: 'Süt ve ekmek al', categoryId: 'c-market' }],
    });
  });

  it('T05: #bilinmeyen işaretli not Gelen Kutusu\'na, diğerleri kategorisine (AC-24)', () => {
    const raw = mockProcess(request('Süt al, rapor yaz #bilinmeyen'));
    expect(raw).toEqual({
      notes: [
        { text: 'Süt al', categoryId: 'c-market', kind: 'task', dueDate: null },
        {
          text: 'Rapor yaz #bilinmeyen',
          categoryId: MOCK_UNKNOWN_CATEGORY_ID,
          kind: 'task',
          dueDate: null,
        },
      ],
    });
    expect(validateProcessorOutput(raw, IDS)).toEqual({
      ok: true,
      notes: [
        { text: 'Süt al', categoryId: 'c-market', kind: 'task', dueDate: null, suggestedCategory: null },
        { text: 'Rapor yaz #bilinmeyen', categoryId: null, kind: 'task', dueDate: null, suggestedCategory: null },
      ],
    });
  });

  it('#bozuk işareti yapısı bozuk yanıt üretir ve doğrulayıcı reddeder', () => {
    expect(processAndValidate('Süt al #BOZUK')).toEqual({ ok: false, error: 'malformed' });
  });
});

describe('mock işlemci — tür ve tarih (ADR-018)', () => {
  it('emirle biten parça görev, diğerleri not', () => {
    expect(guessKind('Süt al')).toBe('task');
    expect(guessKind('Yarın toplantı var')).toBe('note');
    expect(guessKind('Rapor yaz #bozuk')).toBe('task');
  });

  it('«bugün» ve «yarın» istekteki güne göre tarihe çevrilir', () => {
    expect(guessDueDate('Yarın Zehra’yı ara', '2026-12-31')).toBe('2027-01-01');
    expect(guessDueDate('Bugün fatura öde', '2026-12-20')).toBe('2026-12-20');
    expect(guessDueDate('Cuma mail at', '2026-12-20')).toBeNull();
    expect(guessDueDate('Yarın ara', undefined)).toBeNull();
  });

  it('uçtan uca: tür ve tarih doğrulayıcıdan geçer', () => {
    const raw = mockProcess({ ...request('Yarın Zehra’yı ara, toplantı güzeldi'), today: '2026-12-20' });
    expect(validateProcessorOutput(raw, IDS)).toEqual({
      ok: true,
      notes: [
        { text: 'Yarın Zehra’yı ara', categoryId: null, kind: 'task', dueDate: '2026-12-21', suggestedCategory: null },
        { text: 'Toplantı güzeldi', categoryId: 'c-is', kind: 'note', dueDate: null, suggestedCategory: null },
      ],
    });
  });
});

describe('mock işlemci — kategori kuralları', () => {
  it('kullanıcıda o adla kategori yoksa Gelen Kutusu (yeni kategori oluşturmaz)', () => {
    expect(processAndValidate('Süt al', [{ id: 'c-ev', name: 'Ev' }])).toEqual({
      ok: true,
      notes: [{ text: 'Süt al', categoryId: null }],
    });
  });

  it('kategori adı D-06 kuralıyla eşleşir (« market », «İŞ»)', () => {
    const categories = [
      { id: 'm', name: ' market ' },
      { id: 'i', name: 'İŞ' },
    ];
    expect(guessCategoryId('Süt al', categories)).toBe('m');
    expect(guessCategoryId('Toplantıya katıl', categories)).toBe('i');
  });

  it('birden çok kategori eşleşirse belirsiz (Gelen Kutusu)', () => {
    expect(guessCategoryId('Eve süt al', CATEGORIES)).toBeNull();
  });

  it('kısa kelimeler tam eşleşir: «evrak» Ev sayılmaz', () => {
    expect(guessCategoryId('Evrakları getir', CATEGORIES)).toBeNull();
    expect(guessCategoryId('Eve erken git', CATEGORIES)).toBe('c-ev');
  });

  it('cihaz test listesindeki örnekler beklenen kategoriye gider', () => {
    expect(guessCategoryId('Toplantı notlarını hazırla', CATEGORIES)).toBe('c-is');
    expect(guessCategoryId('Bulaşıkları yıka', CATEGORIES)).toBe('c-ev');
    expect(guessCategoryId('Peynir al', CATEGORIES)).toBe('c-market');
    expect(guessCategoryId('Faturayı öde', CATEGORIES)).toBeNull();
  });

  it('büyük harfli ve Türkçe karakterli yazımı tanır', () => {
    expect(guessCategoryId('ÇAMAŞIRLARI KURUT', CATEGORIES)).toBe('c-ev');
    expect(guessCategoryId('İşe git', CATEGORIES)).toBe('c-is');
  });
});

describe('splitIntoParts', () => {
  it('virgül, noktalı virgül, satır sonu ve cümle sonundan böler', () => {
    expect(splitIntoParts('Süt al; rapor yaz\nçamaşırları kurut. Faturayı öde! Ne var?')).toEqual([
      'Süt al',
      'rapor yaz',
      'çamaşırları kurut',
      'Faturayı öde',
      'Ne var',
    ]);
  });

  it('sayı içindeki noktadan bölmez', () => {
    expect(splitIntoParts('2.5 kg un al')).toEqual(['2.5 kg un al']);
  });

  it('yalnız ayırıcıdan oluşan metni tek parça olarak korur', () => {
    expect(splitIntoParts(' ,,, ')).toEqual([',,,']);
  });

  it('bilinen sınır: virgüllü liste bölünür (mock AI değildir)', () => {
    expect(splitIntoParts('Süt, ekmek ve yumurta al')).toEqual(['Süt', 'ekmek ve yumurta al']);
  });
});

describe('createMockProcessor', () => {
  it('kind = mock ve gecikmesiz sonuç döner', async () => {
    const processor = createMockProcessor({ delayMs: 0 });
    expect(processor.kind).toBe('mock');
    await expect(processor.process(request('Süt al'))).resolves.toEqual({
      notes: [{ text: 'Süt al', categoryId: 'c-market', kind: 'task', dueDate: null }],
    });
  });

  it('gecikme süresi sonunda yanıt verir', async () => {
    jest.useFakeTimers();
    try {
      const processor = createMockProcessor({ delayMs: 2000 });
      let done = false;
      const promise = processor.process(request('Süt al')).then(() => {
        done = true;
      });
      await jest.advanceTimersByTimeAsync(1999);
      expect(done).toBe(false);
      await jest.advanceTimersByTimeAsync(1);
      await promise;
      expect(done).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('mock hata simülasyonları (P3)', () => {
  it('internet gerektirmez ve 8 sn zaman aşımı bildirir', () => {
    const processor = createMockProcessor();
    expect(processor.requiresNetwork).toBe(false);
    expect(processor.timeoutMs).toBe(8000);
  });

  it('#hata servis hatası olarak reddedilir', async () => {
    await expect(
      createMockProcessor({ delayMs: 0 }).process(request('Süt al #HATA')),
    ).rejects.toThrow();
  });

  it('#yavas yanıtı zaman aşımından geç verir', async () => {
    jest.useFakeTimers();
    try {
      const processor = createMockProcessor({ delayMs: 0, timeoutMs: 1000 });
      let done = false;
      const promise = processor.process(request('Süt al #yavas')).then(() => {
        done = true;
      });
      await jest.advanceTimersByTimeAsync(1000);
      expect(done).toBe(false);
      await jest.advanceTimersByTimeAsync(1000);
      await promise;
      expect(done).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('mock işlemci — düzeltme örnekleri (BL-08)', () => {
  it('aynı metin daha önce elle taşındıysa o kategoriye koyar (büyük/küçük harf fark etmez)', () => {
    const raw = mockProcess({
      ...request('vitamin al, portakal al'),
      examples: [{ text: 'Vitamin Al', categoryId: 'c-ev' }],
    });
    expect(validateProcessorOutput(raw, IDS)).toMatchObject({
      ok: true,
      notes: [
        { text: 'Vitamin al', categoryId: 'c-ev' },
        { text: 'Portakal al', categoryId: null },
      ],
    });
  });
});
