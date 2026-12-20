/**
 * Tema seçimi (ADR-018'de ertelenen «tema elle seçimi»). Varsayılan telefonun görünüm ayarını
 * izlemektir; kullanıcı açık veya koyuyu sabitleyebilir. Değer `app_settings`'te saklanır.
 */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCE_KEY = 'theme_preference';

export function parseThemePreference(value: string | null): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

/** React Native `Appearance.setColorScheme` değeri: «unspecified» telefonun ayarına döner. */
export function appearanceOverride(preference: ThemePreference): 'light' | 'dark' | 'unspecified' {
  return preference === 'system' ? 'unspecified' : preference;
}
