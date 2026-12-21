import { isSimulation, processingNotice, processingStatusLabel } from '../processingInfo';

describe('processingInfo', () => {
  it('simülasyon her zaman açıkça simülasyon olarak anılır (ADR-014)', () => {
    expect(isSimulation('mock', null)).toBe(true);
    expect(isSimulation('remote', 'mock')).toBe(true);
    expect(isSimulation('remote', 'claude')).toBe(false);
    expect(processingStatusLabel('mock', null)).toBe('Simülasyon');
    expect(processingStatusLabel('remote', 'mock')).toBe('Sunucu simülasyonu');
    expect(processingNotice('mock', null)).toMatch(/gerçek yapay zekâ değildir/);
    expect(processingNotice('remote', 'mock')).toMatch(/gerçek yapay zekâ değildir/);
  });

  it('gerçek AI ve henüz bilinmeyen motor', () => {
    expect(processingStatusLabel('remote', 'claude')).toBe('Claude ile ayrılıyor');
    expect(processingStatusLabel('remote', null)).toBe('Güvenli sunucu');
    expect(processingNotice('remote', 'claude')).toMatch(/Claude yapay zekâsı/);
  });
});
