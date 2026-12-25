import { captureRedirect, captureUrl, parseCaptureText } from '../capture';

const TEXT = 'Süt & ekmek\n1+1 = %50 #ev, %100 ve %zz';

/** expo-router'ın yaptığı gibi parametreyi `times` kez çözer (bozuk kod olduğu gibi kalır). */
function decodeParam(path: string, key: string, times: number): string {
  let value = new RegExp(`[?&]${key}=([^&]*)`).exec(path)?.[1] ?? '';
  for (let i = 0; i < times; i += 1) {
    try {
      value = decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return value;
}

it.each([1, 2, 3])('bağlantıdaki metin %i kez çözülse de bozulmaz', (times) => {
  for (const text of [TEXT, '%50 indirim', '100%']) {
    const links = [
      captureUrl('akillinot', text),
      `exp://127.0.0.1:8081/--/yaz?metin=${encodeURIComponent(text)}&t=5`,
    ];
    for (const link of links) {
      expect(parseCaptureText(decodeParam(captureRedirect(link) ?? '', 'metin', times))).toBe(text);
    }
  }
});

it('zaman damgası korunur', () => {
  expect(captureRedirect('akillinot://yaz?metin=a&t=5')).toBe('/yaz?metin=a&t=5');
});

it('diğer bağlantılara dokunmaz', () => {
  for (const url of ['akillinot://yaz', 'akillinot://category/inbox', 'akillinot://auth-callback?code=1']) {
    expect(captureRedirect(url)).toBeNull();
  }
});
