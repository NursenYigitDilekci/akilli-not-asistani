import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

/**
 * Uygulamanın tek görsel kaynağı (ADR-017). Kütüphane veya design system yok; yalnız sabitler.
 * İlke: sakin, az renkli zemin; tek vurgu rengi; okunur yazı; en az 44 pt dokunma hedefi.
 * Koyu tema (BL-20, ADR-018): telefonun görünüm ayarını izler; iki palet aynı anahtarları taşır.
 */
export const lightColors = {
  background: '#f7f5f0',
  surface: '#ffffff',
  surfaceMuted: '#efece5',
  border: '#e3dfd6',
  text: '#1f2421',
  textMuted: '#6b6f68',
  placeholder: '#a3a69f',
  accent: '#3d6b5a',
  accentPressed: '#2f5546',
  accentDisabled: '#a9bfb5',
  onAccent: '#ffffff',
  success: '#2f7a55',
  successSoft: '#e3f1e8',
  danger: '#b3402e',
  dangerSoft: '#f8e4df',
  warning: '#8a5a12',
  warningSoft: '#f7ecd6',
};

export type Palette = typeof lightColors;
export type ColorScheme = 'light' | 'dark';

export const darkColors: Palette = {
  background: '#141715',
  surface: '#1e2220',
  surfaceMuted: '#282d2a',
  border: '#343a36',
  text: '#e8ebe6',
  textMuted: '#a3a8a1',
  placeholder: '#6e736c',
  accent: '#86bba5',
  accentPressed: '#a3d0bd',
  accentDisabled: '#3b5248',
  onAccent: '#0f1a15',
  success: '#82c7a1',
  successSoft: '#1c3226',
  danger: '#f0907d',
  dangerSoft: '#3b201b',
  warning: '#e2b76a',
  warningSoft: '#3a2e17',
};

export function paletteFor(scheme: ColorScheme): Palette {
  return scheme === 'dark' ? darkColors : lightColors;
}

/** Telefonun görünüm ayarı; bilinmiyorsa açık tema. */
export function useColorSchemeName(): ColorScheme {
  return useColorScheme() === 'dark' ? 'dark' : 'light';
}

/** Etkin tema paleti. */
export function useColors(): Palette {
  return paletteFor(useColorSchemeName());
}

/**
 * Bir stil fabrikasını etkin palete uygular. Fabrika dosya düzeyinde tanımlanır
 * (`const makeStyles = (colors: Palette) => StyleSheet.create({...})`); sonuç tema başına bir kez
 * üretilip saklanır.
 */
const styleCache = new WeakMap<object, Partial<Record<ColorScheme, unknown>>>();

export function useThemedStyles<T>(factory: (colors: Palette) => T): T {
  const scheme = useColorSchemeName();
  return useMemo(() => {
    let entry = styleCache.get(factory);
    if (entry === undefined) {
      entry = {};
      styleCache.set(factory, entry);
    }
    if (entry[scheme] === undefined) {
      entry[scheme] = factory(paletteFor(scheme));
    }
    return entry[scheme] as T;
  }, [factory, scheme]);
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const font = {
  title: 26,
  heading: 17,
  body: 16,
  small: 14,
  caption: 13,
} as const;

/** Apple İK yönergesindeki asgari dokunma hedefi. */
export const MIN_TOUCH = 44;
