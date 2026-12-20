import { captureUrl, MAX_CAPTURE_LENGTH, parseCaptureText } from '../capture';
import { QUICK_ACTIONS, quickActionHref } from '../quickActions';

describe('dışarıdan hızlı giriş (BL-02)', () => {
  it('metni temizler; boşsa null', () => {
    expect(parseCaptureText('  süt al  ')).toBe('süt al');
    expect(parseCaptureText(['ilk', 'ikinci'])).toBe('ilk');
    expect(parseCaptureText('   ')).toBeNull();
    expect(parseCaptureText(undefined)).toBeNull();
    expect(parseCaptureText('a\u0000b\nc')).toBe('ab\nc');
  });

  it('çok uzun metni keser', () => {
    expect(parseCaptureText('x'.repeat(MAX_CAPTURE_LENGTH + 50))).toHaveLength(MAX_CAPTURE_LENGTH);
  });

  it('bağlantı üretir', () => {
    expect(captureUrl('akillinot')).toBe('akillinot://yaz');
    expect(captureUrl('akillinot', 'süt & ekmek')).toBe(
      'akillinot://yaz?metin=s%C3%BCt%20%26%20ekmek',
    );
  });
});

describe('hızlı eylemler (BL-02)', () => {
  it('bilinen eylem sayfasını verir; bilinmeyen null', () => {
    expect(QUICK_ACTIONS.map((a) => a.id)).toEqual(['new-note', 'search', 'inbox']);
    expect(quickActionHref({ id: 'search' })).toBe('/search');
    expect(quickActionHref({ id: 'inbox' })).toBe('/category/inbox');
    expect(quickActionHref({ id: 'kotu' })).toBeNull();
    expect(quickActionHref(undefined)).toBeNull();
  });
});
