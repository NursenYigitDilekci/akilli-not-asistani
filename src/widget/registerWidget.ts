import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';

/**
 * Android widget görev işleyicisini kaydeder (BL-02). Yerel modül yalnız geliştirme/mağaza
 * derlemesinde vardır; Expo Go'da ve iOS'ta hiçbir şey yapmaz. Paket, modül yokken içe aktarılırsa
 * hata verdiğinden ancak modül varsa yüklenir.
 */
export function registerAndroidWidget(): void {
  if (Platform.OS !== 'android') {
    return;
  }
  const available =
    TurboModuleRegistry.get('AndroidWidget') != null || NativeModules.AndroidWidget != null;
  if (!available) {
    return;
  }
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { registerWidgetTaskHandler } =
    require('react-native-android-widget') as typeof import('react-native-android-widget');
  const { widgetTaskHandler } =
    require('./widgetTaskHandler') as typeof import('./widgetTaskHandler');
  /* eslint-enable @typescript-eslint/no-require-imports */
  registerWidgetTaskHandler(widgetTaskHandler);
}
