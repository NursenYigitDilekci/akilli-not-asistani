import { appearanceOverride, parseThemePreference } from '../themePreference';

describe('themePreference', () => {
  it('bilinmeyen veya boş değer «system» olur', () => {
    expect(parseThemePreference(null)).toBe('system');
    expect(parseThemePreference('mor')).toBe('system');
    expect(parseThemePreference('dark')).toBe('dark');
    expect(parseThemePreference('light')).toBe('light');
  });

  it('system, telefonun ayarına döner', () => {
    expect(appearanceOverride('system')).toBe('unspecified');
    expect(appearanceOverride('dark')).toBe('dark');
  });
});
