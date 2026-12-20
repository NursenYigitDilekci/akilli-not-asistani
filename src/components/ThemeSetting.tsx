import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';

import { useDatabase } from '../data/DatabaseProvider';
import { getSetting, setSetting } from '../data/settingsRepository';
import {
  appearanceOverride,
  parseThemePreference,
  THEME_PREFERENCE_KEY,
  type ThemePreference,
} from '../domain/themePreference';
import { ChoiceGroup, SettingBox } from './ChoiceGroup';

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Telefona uy' },
  { value: 'light', label: 'Açık' },
  { value: 'dark', label: 'Koyu' },
];

/** Tema seçimi: telefona uy / açık / koyu. */
export function ThemeSetting() {
  const db = useDatabase();
  const [preference, setPreference] = useState<ThemePreference | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSetting(db, THEME_PREFERENCE_KEY).then(
      (value) => !cancelled && setPreference(parseThemePreference(value)),
      () => !cancelled && setPreference('system'),
    );
    return () => {
      cancelled = true;
    };
  }, [db]);

  async function select(next: ThemePreference) {
    const previous = preference;
    setPreference(next);
    Appearance.setColorScheme(appearanceOverride(next));
    try {
      await setSetting(db, THEME_PREFERENCE_KEY, next);
    } catch {
      setPreference(previous);
      if (previous !== null) {
        Appearance.setColorScheme(appearanceOverride(previous));
      }
    }
  }

  return (
    <SettingBox title="Görünüm" hint="Varsayılan olarak telefonun açık/koyu ayarı izlenir.">
      <ChoiceGroup
        options={OPTIONS}
        selected={preference}
        disabled={preference === null}
        onSelect={(value) => void select(value)}
      />
    </SettingBox>
  );
}

/** Açılışta kayıtlı tema seçimini uygular. Görünür bir şey çizmez. */
export function ThemeKeeper() {
  const db = useDatabase();
  useEffect(() => {
    getSetting(db, THEME_PREFERENCE_KEY).then(
      (value) => {
        const preference = parseThemePreference(value);
        if (preference !== 'system') {
          Appearance.setColorScheme(appearanceOverride(preference));
        }
      },
      () => undefined,
    );
  }, [db]);
  return null;
}
