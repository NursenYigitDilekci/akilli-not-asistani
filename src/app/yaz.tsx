import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { parseCaptureText, toCaptureParam } from '../shortcuts/capture';

/**
 * `akillinot://yaz?metin=...` (BL-02): ana ekrana yönlendirir; metin varsa yazı alanına eklenir,
 * kaydedilmez. `t` aynı metnin tekrar paylaşılmasını ayırt eder.
 */
export default function CaptureRoute() {
  const params = useLocalSearchParams<{ metin?: string | string[] }>();
  const text = parseCaptureText(params.metin);
  const [stamp] = useState(() => String(Date.now()));
  return (
    <Redirect href={text === null ? '/' : { pathname: '/', params: { metin: toCaptureParam(text), t: stamp } }} />
  );
}
