import { captureRedirect, captureUrl } from '../capture';

const TEXT = 'Süt & ekmek\n1+1 = %50 #ev';

it('bağlantıdaki metin bozulmadan iç yola geçer', () => {
  const expected = `/yaz?metin=${encodeURIComponent(TEXT.replace('%', '%25'))}`;
  expect(captureRedirect(captureUrl('akillinot', TEXT))).toBe(expected);
  expect(captureRedirect(`exp://127.0.0.1:8081/--/yaz?metin=${encodeURIComponent(TEXT)}&t=5`)).toBe(
    `${expected}&t=5`,
  );
});

it('diğer bağlantılara dokunmaz', () => {
  for (const url of ['akillinot://yaz', 'akillinot://category/inbox', 'akillinot://auth-callback?code=1']) {
    expect(captureRedirect(url)).toBeNull();
  }
});
