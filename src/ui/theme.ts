/**
 * Uygulamanın tek görsel kaynağı (ADR-017). Kütüphane veya design system yok; yalnız sabitler.
 * İlke: sakin, az renkli zemin; tek vurgu rengi; okunur yazı; en az 44 pt dokunma hedefi.
 */
export const colors = {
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
} as const;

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
